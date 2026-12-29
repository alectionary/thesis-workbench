// @tier ADAPTER-SEAM
// @module src/hub.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  createProjectFromUpload,
  createProjectFromUrl,
  isBlockedHost,
  resolveOpenAlexPdfCandidates,
  runFetchPdfFallback,
} from "../helpers/sut-host.mjs";
import { MANIFEST_FILENAME } from "../helpers/sut-domain.mjs";
import { FakePubBugAdapter } from "../helpers/fake-pubbug-adapter.mjs";
import { buildSyntheticPdf, withTempDir, writeExecutableScript } from "../helpers/workspace-fixtures.mjs";

test("createProjectFromUpload validates extensions/buffers, handles slug collisions, and runs initial check", async () => {
  await withTempDir("thesis-wb-upload-", async (wsDir) => {
    const adapter = new FakePubBugAdapter();

    await assert.rejects(
      () =>
        createProjectFromUpload({
          workspaceDir: wsDir,
          filename: "archive.zip",
          buffer: Buffer.from("zipbytes"),
          adapter,
        }),
      /Unsupported file type/i,
    );

    await assert.rejects(
      () =>
        createProjectFromUpload({
          workspaceDir: wsDir,
          filename: "chapter.md",
          buffer: Buffer.alloc(0),
          adapter,
        }),
      /empty/i,
    );

    await assert.rejects(
      () =>
        createProjectFromUpload({
          workspaceDir: wsDir,
          filename: "stirling-html-error.pdf",
          buffer: Buffer.from("<!DOCTYPE html><html><body>Access denied</body></html>", "utf8"),
          adapter,
        }),
      /not a valid PDF/i,
    );
    assert.equal(
      existsSync(join(wsDir, "stirling-html-error")),
      false,
      "Invalid PDF upload must not leave behind a broken project directory",
    );

    const buf = Buffer.from("# Chapter 1\n\nWe observed 10 of 20 (50.0%).\n", "utf8");
    const first = await createProjectFromUpload({
      workspaceDir: wsDir,
      filename: "my thesis (v1).md",
      buffer: buf,
      adapter,
    });
    const second = await createProjectFromUpload({
      workspaceDir: wsDir,
      filename: "my thesis (v1).md",
      buffer: buf,
      adapter,
    });

    assert.notEqual(first.projectDir, second.projectDir, "Slug collision must allocate unique directory");
    assert.ok(existsSync(join(first.projectDir, MANIFEST_FILENAME)));
    assert.ok(existsSync(join(second.projectDir, MANIFEST_FILENAME)));
    assert.equal(first.report.rollup.totalFlags, 0);
  });
});

test("createProjectFromUrl enforces SSRF matrix across protocols, IPv4, IPv6, redirects, and HTML citation links", async () => {
  await withTempDir("thesis-wb-ssrf-", async (wsDir) => {
    const adapter = new FakePubBugAdapter();

    // Non-HTTP protocols
    for (const badProto of ["file:///etc/passwd", "ftp://example.org/thesis.pdf", "not-a-url"]) {
      await assert.rejects(
        () => createProjectFromUrl({ workspaceDir: wsDir, inputUrl: badProto, adapter }),
      );
    }

    // Blocked private/local hostnames (including WHATWG hex-normalized ::ffff:..., CGNAT, ULA, link-local, and 0.0.0.0/8)
    assert.equal(isBlockedHost("8.8.8.8"), false);
    assert.equal(isBlockedHost("100.63.255.255"), false);
    assert.equal(isBlockedHost("100.128.0.1"), false);
    assert.equal(isBlockedHost(""), true);

    for (const blockedUrl of [
      "http://localhost:8080/a.pdf",
      "http://127.0.0.1:4321/a.pdf",
      "http://[::1]:4321/a.pdf",
      "http://[::ffff:127.0.0.1]:4321/a.pdf",
      "http://[::ffff:169.254.169.254]/a.pdf",
      "http://[fd00::1]/a.pdf",
      "http://[fe80::1]/a.pdf",
      "http://0.0.0.0/a.pdf",
      "http://0.1.2.3/a.pdf",
      "http://10.0.0.1/a.pdf",
      "http://100.64.0.1/a.pdf",
      "http://100.127.255.254/a.pdf",
      "http://169.254.169.254/latest/meta-data/",
      "http://192.168.1.10/a.pdf",
      "http://172.16.0.5/a.pdf",
      "http://printer.local/a.pdf",
      "http://metadata.internal/a.pdf",
    ]) {
      await assert.rejects(
        () => createProjectFromUrl({ workspaceDir: wsDir, inputUrl: blockedUrl, adapter }),
        /private|local/i,
        `Expected SSRF block for ${blockedUrl}`,
      );
    }

    // Redirect from public host to loopback must be blocked
    await assert.rejects(
      () =>
        createProjectFromUrl({
          workspaceDir: wsDir,
          inputUrl: "https://public.example.edu/redirect",
          adapter,
          fetchImpl: async () => ({
            ok: true,
            status: 200,
            url: "http://127.0.0.1:4321/secret.pdf",
            headers: new Headers({ "content-type": "application/pdf" }),
            async arrayBuffer() {
              return buildSyntheticPdf([{ lines: ["secret"] }]);
            },
          }),
        }),
      /blocked local address/i,
    );

    // Public HTML page whose citation_pdf_url points to localhost must be blocked
    await assert.rejects(
      () =>
        createProjectFromUrl({
          workspaceDir: wsDir,
          inputUrl: "https://public.example.edu/item/1",
          adapter,
          fetchImpl: async () => ({
            ok: true,
            status: 200,
            url: "https://public.example.edu/item/1",
            headers: new Headers({ "content-type": "text/html" }),
            async text() {
              return '<html><head><meta name="citation_pdf_url" content="http://127.0.0.1/evil.pdf" /></head></html>';
            },
          }),
        }),
      /blocked local address/i,
    );

    // Second-hop redirect: public citation_pdf_url that HTTP-redirects to loopback/companion must be blocked
    await assert.rejects(
      () =>
        createProjectFromUrl({
          workspaceDir: wsDir,
          inputUrl: "https://public.example.edu/item/2",
          adapter,
          fetchImpl: async (url) => {
            if (String(url).endsWith("/item/2")) {
              return {
                ok: true,
                status: 200,
                url: "https://public.example.edu/item/2",
                headers: new Headers({ "content-type": "text/html" }),
                async text() {
                  return '<html><head><meta name="citation_pdf_url" content="https://public.example.edu/dl/2" /></head></html>';
                },
              };
            }
            return {
              ok: true,
              status: 200,
              url: "http://127.0.0.1:3976/secret.pdf",
              headers: new Headers({ "content-type": "application/pdf" }),
              async arrayBuffer() {
                return buildSyntheticPdf([{ lines: ["secret"] }]);
              },
            };
          },
        }),
      /blocked local address/i,
    );
  });
});

test("createProjectFromUrl handles direct PDF, HTML discovery, and browser-download error fallbacks", async () => {
  await withTempDir("thesis-wb-url-ok-", async (wsDir) => {
    const adapter = new FakePubBugAdapter();
    const pdfBytes = buildSyntheticPdf([{ lines: ["Chapter 1: External Thesis"] }]);

    // 1. Direct PDF download
    const direct = await createProjectFromUrl({
      workspaceDir: wsDir,
      inputUrl: "https://archive.example.edu/dissertation.pdf",
      adapter,
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        url: "https://archive.example.edu/dissertation.pdf",
        headers: new Headers({ "content-type": "application/pdf" }),
        async arrayBuffer() {
          return pdfBytes;
        },
      }),
    });
    assert.equal(direct.manifest.mode, "external_replication");
    assert.equal(direct.pdfUrl, "https://archive.example.edu/dissertation.pdf");

    // 2. HTML landing page -> citation_pdf_url -> PDF
    const fromHtml = await createProjectFromUrl({
      workspaceDir: wsDir,
      inputUrl: "https://repo.example.edu/diss/99",
      adapter,
      fetchImpl: async (url) => {
        if (String(url).endsWith("/diss/99")) {
          return {
            ok: true,
            status: 200,
            url: String(url),
            headers: new Headers({ "content-type": "text/html" }),
            async text() {
              return '<html><head><meta name="citation_title" content="Discovered Thesis" /><meta name="citation_pdf_url" content="/files/diss99.pdf" /></head></html>';
            },
          };
        }
        return {
          ok: true,
          status: 200,
          url: String(url),
          headers: new Headers({ "content-type": "application/pdf" }),
          async arrayBuffer() {
            return pdfBytes;
          },
        };
      },
    });
    assert.equal(fromHtml.manifest.title, "Discovered Thesis");
    assert.equal(fromHtml.pdfUrl, "https://repo.example.edu/files/diss99.pdf");

    // 2b. application/octet-stream whose body is actually HTML falls back to HTML link discovery + RFC 5987 filename*
    const fromOctetHtml = await createProjectFromUrl({
      workspaceDir: wsDir,
      inputUrl: "https://repo.example.edu/download/101",
      adapter,
      fetchImpl: async (url) => {
        if (String(url).endsWith("/download/101")) {
          const htmlBytes = Buffer.from(
            '<html><head><meta name="citation_title" content="Octet Fallback Thesis" /><meta name="citation_pdf_url" content="/files/real101.pdf" /></head></html>',
            "utf8",
          );
          return {
            ok: true,
            status: 200,
            url: String(url),
            headers: new Headers({ "content-type": "application/octet-stream" }),
            async arrayBuffer() {
              return htmlBytes;
            },
          };
        }
        return {
          ok: true,
          status: 200,
          url: String(url),
          headers: new Headers({
            "content-type": "application/pdf",
            "content-disposition": "attachment; filename*=UTF-8''Real%20Thesis%20101.pdf",
          }),
          async arrayBuffer() {
            return pdfBytes;
          },
        };
      },
    });
    assert.equal(fromOctetHtml.manifest.title, "Octet Fallback Thesis");
    assert.equal(fromOctetHtml.pdfUrl, "https://repo.example.edu/files/real101.pdf");

    // 3. Cloudflare 403 -> needsBrowserDownload: true
    await assert.rejects(
      () =>
        createProjectFromUrl({
          workspaceDir: wsDir,
          inputUrl: "https://gated.example.edu/diss.pdf",
          adapter,
          fetchImpl: async () => ({
            ok: false,
            status: 403,
            headers: new Headers({ "cf-mitigated": "challenge" }),
          }),
        }),
      (err) => err.needsBrowserDownload === true && err.openUrl === "https://gated.example.edu/diss.pdf",
    );

    // 4. HTML login wall pretending to be PDF (fails %PDF- magic header check)
    await assert.rejects(
      () =>
        createProjectFromUrl({
          workspaceDir: wsDir,
          inputUrl: "https://login.example.edu/thesis.pdf",
          adapter,
          fetchImpl: async () => ({
            ok: true,
            status: 200,
            url: "https://login.example.edu/thesis.pdf",
            headers: new Headers({ "content-type": "application/pdf" }),
            async arrayBuffer() {
              return Buffer.from("<html><body>Please sign in</body></html>", "utf8");
            },
          }),
        }),
      (err) => err.needsBrowserDownload === true && /web page instead of a PDF/i.test(err.message),
    );

    // 5. Bitstream URL served as application/octet-stream with Content-Disposition filename="*.pdf"
    const octetStream = await createProjectFromUrl({
      workspaceDir: wsDir,
      inputUrl: "https://cdr.example.edu/downloads/s7526d687",
      adapter,
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        url: "https://cdr.example.edu/downloads/s7526d687",
        headers: new Headers({
          "content-type": "application/octet-stream",
          "content-disposition": 'attachment; filename="quinn-2014.pdf"',
        }),
        async arrayBuffer() {
          return pdfBytes;
        },
      }),
    });
    assert.equal(octetStream.manifest.mode, "external_replication");
    assert.equal(octetStream.manifest.chapters[0].status, "ready");
    assert.ok(octetStream.manifest.root_document.includes("quinn-2014.pdf"));

    // 6. Slow/hanging repository hits AbortSignal timeout and returns clean browser-download guidance
    //    (Keep a ref'd timer until abort fires because Node 22's AbortSignal.timeout uses an unref'd timer.)
    await assert.rejects(
      () =>
        createProjectFromUrl({
          workspaceDir: wsDir,
          inputUrl: "https://slow-repo.example.edu/handle/1808/33532",
          adapter,
          fetchTimeoutMs: 25,
          fetchImpl: async (_url, opts) =>
            new Promise((_resolve, reject) => {
              const keepAlive = setTimeout(() => {}, 2000);
              opts?.signal?.addEventListener("abort", () => {
                clearTimeout(keepAlive);
                const err = new Error("The operation was aborted due to timeout");
                err.name = "TimeoutError";
                reject(err);
              });
            }),
        }),
      (err) => err.needsBrowserDownload === true && /Timed out waiting for slow-repo\.example\.edu/i.test(err.message),
    );
  });
});

test("createProjectFromUrl supports opt-in OpenAlex/Europe PMC (+ OPENALEX_API_KEY) and local fetchpdf recovery for published DOIs, disabled under PUBBUG_OFFLINE_ONLY=1", async () => {
  await withTempDir("thesis-wb-url-oa-", async (wsDir) => {
    const adapter = new FakePubBugAdapter();
    const pdfBytes = buildSyntheticPdf([{ lines: ["Chapter 1: Recovered Published Work"] }]);
    const fakeKey = "oa-test-key-do-not-expose";

    // 1. resolveOpenAlexPdfCandidates ranks OA, Europe PMC, filters SSRF hosts, and hides OPENALEX_API_KEY in displayUrl
    const resolved = await resolveOpenAlexPdfCandidates("10.1234/thesis.2025", {
      openAlexApiKey: fakeKey,
      fetchImpl: async (url) => {
        assert.match(String(url), /api\.openalex\.org\/works\/https:\/\/doi\.org\/10\.1234%2Fthesis\.2025\?api_key=/);
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              id: "https://openalex.org/W4400123456",
              title: "OpenAlex Recovered Dissertation",
              best_oa_location: { pdf_url: "http://127.0.0.1/ssrf-should-drop.pdf" },
              locations: [{ pdf_url: "https://repo.example.org/oa.pdf" }],
              ids: { pmcid: "https://pmc.ncbi.nlm.nih.gov/articles/PMC7654321" },
              open_access: { oa_url: "https://oa.example.org/landing" },
            };
          },
        };
      },
    });
    assert.equal(resolved.title, "OpenAlex Recovered Dissertation");
    assert.deepEqual(
      resolved.candidates.map((c) => c.source),
      ["openalex_location", "europepmc", "openalex_oa_url", "openalex_content"],
    );
    const contentCand = resolved.candidates.find((c) => c.source === "openalex_content");
    assert.equal(contentCand.displayUrl, "https://content.openalex.org/works/W4400123456.pdf");
    assert.ok(contentCand.url.includes(`api_key=${fakeKey}`));

    // 2. Bare DOI import falls back to OpenAlex content.openalex.org when publisher returns 403, without leaking API key in pdfUrl
    const viaOpenAlex = await createProjectFromUrl({
      workspaceDir: wsDir,
      inputUrl: "10.1234/thesis.2025",
      adapter,
      openAlexApiKey: fakeKey,
      env: {},
      fetchImpl: async (url) => {
        const s = String(url);
        if (s.startsWith("https://doi.org/")) {
          return { ok: false, status: 403, headers: new Headers({ "cf-mitigated": "challenge" }) };
        }
        if (s.startsWith("https://api.openalex.org/works/")) {
          return {
            ok: true,
            status: 200,
            headers: new Headers({ "content-type": "application/json" }),
            async json() {
              return {
                id: "https://openalex.org/W4400123456",
                title: "Recovered Via OpenAlex Content",
                ids: {},
                locations: [],
              };
            },
          };
        }
        if (s.startsWith("https://content.openalex.org/works/W4400123456.pdf?api_key=")) {
          return {
            ok: true,
            status: 200,
            url: s,
            headers: new Headers({ "content-type": "application/pdf" }),
            async arrayBuffer() {
              return pdfBytes;
            },
          };
        }
        return { ok: false, status: 404, headers: new Headers() };
      },
    });
    assert.equal(viaOpenAlex.manifest.mode, "external_replication");
    assert.equal(viaOpenAlex.manifest.doi, "10.1234/thesis.2025");
    assert.equal(viaOpenAlex.manifest.title, "Recovered Via OpenAlex Content");
    assert.equal(viaOpenAlex.recoverySource, "openalex_content");
    assert.equal(viaOpenAlex.pdfUrl, "https://content.openalex.org/works/W4400123456.pdf");
    assert.equal(viaOpenAlex.pdfUrl.includes(fakeKey), false);

    // 3. Opt-in fetchpdf fallback recovers a 403-blocked DOI URL when OpenAlex has no OA copy (resolving UNPAYWALL_EMAIL from injected env)
    const fetchpdfCalls = [];
    const viaFetchPdf = await createProjectFromUrl({
      workspaceDir: wsDir,
      inputUrl: "https://publisher.example.org/doi/10.5555/blocked.2026",
      adapter,
      openAlexFallback: false,
      fetchpdfFallback: true,
      env: { UNPAYWALL_EMAIL: "researcher@example.org" },
      fetchImpl: async () => ({
        ok: false,
        status: 403,
        headers: new Headers(),
      }),
      fetchpdfRunner: async (doi, opts) => {
        fetchpdfCalls.push({ doi, opts });
        return { ok: true, buffer: pdfBytes, filename: "blocked-2026.pdf", source: "fetchpdf" };
      },
    });
    assert.equal(viaFetchPdf.recoverySource, "fetchpdf");
    assert.equal(viaFetchPdf.manifest.doi, "10.5555/blocked.2026");
    assert.equal(fetchpdfCalls.length, 1);
    assert.equal(fetchpdfCalls[0].doi, "10.5555/blocked.2026");
    assert.equal(fetchpdfCalls[0].opts.unpaywallEmail, "researcher@example.org");

    // 3b. Injected env: {} isolates OPENALEX_API_KEY and UNPAYWALL_EMAIL from host process.env
    const seenOaUrls = [];
    await assert.rejects(
      () =>
        createProjectFromUrl({
          workspaceDir: wsDir,
          inputUrl: "10.5555/env-isolation.2026",
          adapter,
          env: {},
          fetchImpl: async (url) => {
            seenOaUrls.push(String(url));
            return { ok: false, status: 403, headers: new Headers() };
          },
        }),
      (err) => err.needsBrowserDownload === true,
    );
    assert.ok(seenOaUrls.some((u) => u.startsWith("https://api.openalex.org/works/") && !u.includes("api_key=")));

    // 4. PUBBUG_OFFLINE_ONLY=1 strictly blocks BOTH OpenAlex and fetchpdf fallbacks
    let fetchpdfCalledOffline = false;
    let openAlexCalledOffline = false;
    await assert.rejects(
      () =>
        createProjectFromUrl({
          workspaceDir: wsDir,
          inputUrl: "10.5555/offline-check.2026",
          adapter,
          openAlexFallback: true,
          fetchpdfFallback: true,
          env: { PUBBUG_OFFLINE_ONLY: "1" },
          fetchImpl: async (url) => {
            if (String(url).includes("openalex.org")) openAlexCalledOffline = true;
            return { ok: false, status: 403, headers: new Headers() };
          },
          fetchpdfRunner: async () => {
            fetchpdfCalledOffline = true;
            return { ok: true, buffer: pdfBytes, filename: "nope.pdf", source: "fetchpdf" };
          },
        }),
      (err) => err.needsBrowserDownload === true,
    );
    assert.equal(openAlexCalledOffline, false);
    assert.equal(fetchpdfCalledOffline, false);

    // 5. runFetchPdfFallback invokes fetchpdf with --no-playwright --no-cookies --tracksource --email and handles missing CLI cleanly
    const missingRes = await runFetchPdfFallback("10.5555/blocked.2026", { searchPath: "" });
    assert.equal(missingRes.ok, false);
    assert.match(missingRes.reason, /not installed/i);

    const mockBinDir = join(wsDir, "mock-fetchpdf-bin");
    const pdfHex = pdfBytes.toString("hex");
    writeExecutableScript(
      join(mockBinDir, "fetchpdf"),
      `#!/bin/sh
out=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    -o) out="$2"; shift 2 ;;
    *) shift ;;
  esac
done
node -e 'require("node:fs").writeFileSync(process.argv[1], Buffer.from("${pdfHex}", "hex"))' "$out/recovered.pdf"
`,
    );
    const seenArgs = [];
    const cliOk = await runFetchPdfFallback("10.5555/blocked.2026", {
      searchPath: mockBinDir,
      unpaywallEmail: "researcher@example.org",
      execFileImpl: async (bin, args) => {
        seenArgs.push({ bin, args });
        const { execFile } = await import("node:child_process");
        const { promisify } = await import("node:util");
        return promisify(execFile)(bin, args);
      },
    });
    assert.equal(cliOk.ok, true);
    assert.equal(cliOk.source, "fetchpdf");
    assert.equal(cliOk.filename, "recovered.pdf");
    assert.ok(seenArgs[0].args.includes("--no-playwright"));
    assert.ok(seenArgs[0].args.includes("--no-cookies"));
    assert.ok(seenArgs[0].args.includes("--tracksource"));
    assert.ok(seenArgs[0].args.includes("--email"));
    assert.ok(seenArgs[0].args.includes("researcher@example.org"));
  });
});
