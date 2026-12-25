# Thesis Workbench one-line installer for Windows 10 / 11 (PowerShell)
# Usage:
#   irm https://raw.githubusercontent.com/alectionary/thesis-workbench/main/install.ps1 | iex

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "=== Thesis Workbench Installer for Windows (Local-First · No AI Subscription Required) ===" -ForegroundColor Cyan
Write-Host ""

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Host "Node.js 22+ is required. Install it free from https://nodejs.org (or run: winget install OpenJS.NodeJS.LTS)" -ForegroundColor Yellow
    exit 1
}

$nodeMajor = [int](& node -p 'Number(process.versions.node.split(".")[0])')
if ($nodeMajor -lt 22) {
    Write-Host "Found Node.js $(& node -v), but Node.js 22+ is required. Update free at https://nodejs.org." -ForegroundColor Yellow
    exit 1
}

$installRoot = if ($env:THESIS_WORKBENCH_INSTALL_DIR) { $env:THESIS_WORKBENCH_INSTALL_DIR } else { Join-Path $HOME "ThesisWorkbench" }
$pubbugDir = Join-Path $installRoot "pubbug"
$workbenchDir = Join-Path $installRoot "thesis-workbench"
$projectsDir = Join-Path $installRoot "projects"

New-Item -ItemType Directory -Force -Path $projectsDir | Out-Null

function Install-Repo($repoSlug, $destDir) {
    $repoName = ($repoSlug -split "/")[-1]
    $gitCmd = Get-Command git -ErrorAction SilentlyContinue
    if ((Test-Path (Join-Path $destDir ".git")) -and $gitCmd) {
        Write-Host "Updating $repoSlug..."
        & git -C $destDir remote set-url origin "https://github.com/$repoSlug.git" | Out-Null
        & git -C $destDir fetch --depth 1 origin main | Out-Null
        & git -C $destDir pull --ff-only origin main | Out-Null
        return
    }
    if ($gitCmd) {
        Write-Host "Downloading $repoSlug..."
        if (Test-Path $destDir) { Remove-Item -Recurse -Force $destDir }
        & git clone --depth 1 "https://github.com/$repoSlug.git" $destDir | Out-Null
    } else {
        Write-Host "Downloading $repoSlug ZIP (git not required)..."
        $zipPath = Join-Path $env:TEMP "$repoName-main.zip"
        Invoke-WebRequest -Uri "https://github.com/$repoSlug/archive/refs/heads/main.zip" -OutFile $zipPath
        if (Test-Path $destDir) { Remove-Item -Recurse -Force $destDir }
        Expand-Archive -Path $zipPath -DestinationPath $installRoot -Force
        Move-Item -Path (Join-Path $installRoot "$repoName-main") -Destination $destDir
        Remove-Item -Force $zipPath
    }
}

Install-Repo "dnncha/pubbug" $pubbugDir
Install-Repo "alectionary/thesis-workbench" $workbenchDir

if (-not (Test-Path (Join-Path $pubbugDir "node_modules\typescript"))) {
    Write-Host "Installing PubBug engine dependencies..."
    & npm --prefix $pubbugDir install --no-audit --no-fund | Out-Null
}

# Create clean Windows launcher that opens built-in Microsoft Edge in standalone desktop --app mode
$psLauncher = Join-Path $installRoot "Launch-ThesisWorkbench.ps1"
$cliPath = Join-Path $workbenchDir "bin\thesis-workbench.mjs"

@"
`$ErrorActionPreference = "SilentlyContinue"
`$url = "http://127.0.0.1:4321/"
`$alreadyUp = `$false
try {
    `$r = Invoke-WebRequest -Uri "http://127.0.0.1:4321/api/hub/projects" -TimeoutSec 1
    if (`$r.StatusCode -eq 200) { `$alreadyUp = `$true }
} catch {}

if (-not `$alreadyUp) {
    Start-Process -FilePath "node" -ArgumentList "`"$cliPath`" app --port 4321" -WindowStyle Hidden
    for (`$i = 0; `$i -lt 30; `$i++) {
        Start-Sleep -Milliseconds 200
        try {
            `$r = Invoke-WebRequest -Uri "http://127.0.0.1:4321/api/hub/projects" -TimeoutSec 1
            if (`$r.StatusCode -eq 200) { break }
        } catch {}
    }
}

`$edgePaths = @(
    "`$env:ProgramFiles(x86)\Microsoft\Edge\Application\msedge.exe",
    "`$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
)
`$edge = `$edgePaths | Where-Object { Test-Path `$_ } | Select-Object -First 1
if (`$edge) {
    Start-Process -FilePath `$edge -ArgumentList "--app=`$url --window-size=1380,880"
} else {
    Start-Process `$url
}
"@ | Set-Content -Path $psLauncher -Encoding UTF8

# Wrap in silent .vbs so double-clicking the Desktop icon opens cleanly without a black terminal flash
$vbsLauncher = Join-Path $installRoot "Launch-ThesisWorkbench.vbs"
@"
Set shell = CreateObject("WScript.Shell")
shell.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""$psLauncher""", 0, False
"@ | Set-Content -Path $vbsLauncher -Encoding ASCII

$desktopDir = [Environment]::GetFolderPath("Desktop")
$shortcutPath = Join-Path $desktopDir "Thesis Workbench.lnk"
$wsh = New-Object -ComObject WScript.Shell
$shortcut = $wsh.CreateShortcut($shortcutPath)
$shortcut.TargetPath = "wscript.exe"
$shortcut.Arguments = "`"$vbsLauncher`""
$shortcut.WorkingDirectory = $installRoot
$shortcut.Description = "Thesis Workbench — Local-First Dissertation Verification"
$shortcut.Save()

Write-Host ""
Write-Host "Done! Created Desktop shortcut: $shortcutPath" -ForegroundColor Green
Write-Host "Next time, just double-click 'Thesis Workbench' on your Desktop." -ForegroundColor Green
Write-Host "Launching Thesis Workbench now..."
Start-Process -FilePath "wscript.exe" -ArgumentList "`"$vbsLauncher`""
