param(
    [Parameter(Mandatory = $true)][string]$JavaHome,
    [string]$BuildRoot = 'D:\AbidingAnchor-build\production',
    [switch]$VerifySigning
)

$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath (Join-Path $JavaHome 'bin\java.exe'))) {
    throw 'Select an installed JDK 21 directory.'
}
$root = [IO.Path]::GetFullPath($BuildRoot)
if ([IO.Path]::GetPathRoot($root) -ne 'D:\') {
    throw 'Select a build cache directory on D:.'
}
$env:JAVA_HOME = $JavaHome
$env:GRADLE_USER_HOME = Join-Path $root 'gradle-user'
$env:GRADLE_RO_DEP_CACHE = 'D:\AbidingAnchor-build\user-gradle\caches'
$env:TEMP = Join-Path $root 'tmp'
$env:TMP = $env:TEMP
New-Item -ItemType Directory -Force -Path $env:TEMP | Out-Null
$env:ANDROID_USER_HOME = Join-Path $root 'android-user'
$projectCache = Join-Path $root 'project-cache'
$buildOut = Join-Path $root 'build'
$gradleArgs = @('--no-daemon', '--console=plain', '--project-cache-dir', $projectCache, "-PabidingBuildRoot=$buildOut")
$android = Join-Path $PSScriptRoot '..\android'
$cachedGradle = Get-ChildItem -LiteralPath 'D:\AbidingAnchor-build\user-gradle\wrapper\dists\gradle-8.14.3-all' -Filter gradle.bat -Recurse -ErrorAction SilentlyContinue |
    Select-Object -First 1 -ExpandProperty FullName
$gradle = if ($cachedGradle) { $cachedGradle } else { Join-Path $android 'gradlew.bat' }
if ($VerifySigning) {
    $store = Read-Host -AsSecureString 'Upload keystore password'
    $key = Read-Host -AsSecureString 'Upload key password (Enter if the same)'
    try {
        $env:ABIDING_UPLOAD_STORE_PASSWORD = [Net.NetworkCredential]::new('', $store).Password
        Remove-Item Env:ABIDING_UPLOAD_KEY_PASSWORD -ErrorAction SilentlyContinue
        if ($key.Length) {
            $env:ABIDING_UPLOAD_KEY_PASSWORD = [Net.NetworkCredential]::new('', $key).Password
        }
        Push-Location -LiteralPath $android
        try {
            & $gradle @gradleArgs :app:verifyUploadSigning :app:signingReport
            if ($LASTEXITCODE -ne 0) { throw 'Android upload signing verification failed.' }
        } finally {
            Pop-Location
        }
    } finally {
        Remove-Item Env:ABIDING_UPLOAD_STORE_PASSWORD,Env:ABIDING_UPLOAD_KEY_PASSWORD -ErrorAction SilentlyContinue
        $store.Dispose()
        $key.Dispose()
    }
} else {
    Push-Location -LiteralPath $android
    try {
        & $gradle @gradleArgs --continue :app:testDebugUnitTest :app:testReleaseUnitTest :app:lintDebug :app:lintRelease
        if ($LASTEXITCODE -ne 0) { throw 'Android tests or lint failed.' }
    } finally {
        Pop-Location
    }
}
