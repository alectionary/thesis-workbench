export async function invokeHandler(handler, method, urlPath, bodyObj, headers = {}) {
  const bodyStr = bodyObj !== undefined ? JSON.stringify(bodyObj) : "";
  return invokeRawHandler(handler, method, urlPath, bodyStr ? Buffer.from(bodyStr, "utf8") : null, headers);
}

export async function invokeRawHandler(handler, method, urlPath, rawBuffer = null, headers = {}) {
  const req = {
    method,
    url: urlPath,
    headers,
    async *[Symbol.asyncIterator]() {
      if (rawBuffer && rawBuffer.length > 0) {
        yield Buffer.isBuffer(rawBuffer) ? rawBuffer : Buffer.from(String(rawBuffer), "utf8");
      }
    },
  };
  let statusCode = 200;
  let resHeaders = {};
  const chunks = [];
  const res = {
    setHeader(name, value) {
      resHeaders[name] = value;
    },
    writeHead(code, hdrs) {
      statusCode = code;
      resHeaders = { ...resHeaders, ...(hdrs || {}) };
    },
    end(chunk) {
      if (chunk !== undefined && chunk !== null) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8"));
      }
    },
  };
  await handler(req, res);
  const rawBody = Buffer.concat(chunks);
  return {
    statusCode,
    headers: resHeaders,
    rawBody,
    body: rawBody.toString("utf8"),
    json() {
      return JSON.parse(rawBody.toString("utf8"));
    },
  };
}
