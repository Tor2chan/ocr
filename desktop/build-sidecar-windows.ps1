# Build the MangaOCR sidecar for Windows (run this ON a Windows machine).
#
# Requires:
#   - Python 3.12 (64-bit) available as `python`
#   - Git (to clone the manga-ocr source)
#
# Output: ./sidecar/win/manga-ocr-service/manga-ocr-service.exe
# Then run: npx electron-builder --win nsis

$ErrorActionPreference = "Stop"

$DesktopDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ServiceDir = Join-Path $DesktopDir "manga-ocr-service"
$RepoDir = Join-Path $DesktopDir "manga-ocr-src"
$ModelDir = Join-Path $DesktopDir "sidecar-model"
$VenvDir = Join-Path $DesktopDir ".venv-sidecar"
$OutDir = Join-Path $DesktopDir "sidecar\win"
$Pip = Join-Path $VenvDir "Scripts\pip.exe"
$PyInstaller = Join-Path $VenvDir "Scripts\pyinstaller.exe"

# Source of the MangaOCR engine
if (-not (Test-Path $RepoDir)) {
  git clone --depth 1 https://github.com/kha-white/manga-ocr $RepoDir
}
Copy-Item (Join-Path $ServiceDir "manga_ocr_service.py") (Join-Path $RepoDir "manga_ocr_service.py") -Force

if (-not (Test-Path $VenvDir)) {
  python -m venv $VenvDir
}

& $Pip install --upgrade pip
& $Pip install torch --index-url https://download.pytorch.org/whl/cpu
& $Pip install -e $RepoDir fastapi "uvicorn[standard]" python-multipart pyinstaller huggingface_hub

# Model weights, bundled next to the service so nothing is downloaded at runtime
if (-not (Test-Path $ModelDir)) {
  & (Join-Path $VenvDir "Scripts\python.exe") -c "from huggingface_hub import snapshot_download; snapshot_download('kha-white/manga-ocr-base', local_dir=r'$ModelDir')"
}

Push-Location $RepoDir
try {
  & $PyInstaller --noconfirm --clean `
    --name manga-ocr-service --onedir `
    --collect-all manga_ocr --collect-all transformers --collect-all unidic_lite --collect-all fugashi --collect-all kernels `
    --hidden-import uvicorn.logging --hidden-import uvicorn.loops.auto `
    --hidden-import uvicorn.protocols.http.auto --hidden-import uvicorn.protocols.websockets.auto `
    --hidden-import uvicorn.lifespan.on `
    --add-data "$ModelDir;model" `
    --distpath $OutDir `
    --workpath "$env:TEMP\manga-ocr-pyi" `
    --specpath "$env:TEMP\manga-ocr-spec" `
    manga_ocr_service.py
} finally {
  Pop-Location
}

Write-Host ""
Write-Host "Sidecar built at: $OutDir\manga-ocr-service"
Write-Host "Next: npx electron-builder --win nsis"
