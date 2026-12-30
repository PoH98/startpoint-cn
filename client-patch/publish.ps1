# Build on Windows x64 with JDK 21+ and the Windows .NET Framework compiler.
param([Parameter(Mandatory=$true)][string]$OutputDir)
$ErrorActionPreference = 'Stop'
$root = (New-Item -ItemType Directory -Force $OutputDir).FullName
$cache = (New-Item -ItemType Directory -Force "$root\build").FullName
$stage = (New-Item -ItemType Directory "$cache\stage-$([guid]::NewGuid())").FullName
$bundle = "$stage\bundle"
New-Item -ItemType Directory $bundle,"$bundle\runtime","$bundle\ffdec" | Out-Null

function Get-PinnedFile($name,$url,$hash) {
    $file = Join-Path $cache $name
    if (!(Test-Path -LiteralPath $file)) {
        curl.exe --proto '=https' --retry 2 -fsSL -o $file $url
        if ($LASTEXITCODE) { throw "Download failed for $name" }
    }
    if ((Get-FileHash -LiteralPath $file).Hash -ne $hash) { throw "Checksum mismatch for $name" }
}
Get-PinnedFile node.exe https://nodejs.org/dist/v24.14.0/win-x64/node.exe 63c259c81e5d472b5f11c8d506070130cb04a1ecf84b80377a34ed6ec9048088
Get-PinnedFile node-license.txt https://raw.githubusercontent.com/nodejs/node/v24.14.0/LICENSE 4573185D56580DA2B890BA34A85A409257640F1C5632EADE4300137266194D18
Get-PinnedFile apksig.jar https://dl.google.com/dl/android/maven2/com/android/tools/build/apksig/8.10.1/apksig-8.10.1.jar c070ed1394629d74641aa0906f60b2ffa1ee77e6366a1f93437f59717b1aeb89
Get-PinnedFile jre.zip 'https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.13.1%2B2/OpenJDK21U-jre_x64_windows_hotspot_21.0.13.1_2.zip' e15ee1e54a5a3b38027a09cedfa87bc3348d7dd3ce50866dd3d9671d7fffc6c1
Get-PinnedFile ff.zip https://github.com/jindrapetrik/jpexs-decompiler/releases/download/version24.0.1/ffdec_24.0.1.zip c7c1dc24f5da682365411fe9b34a0459e35a31fcaaab13b8f81b55018ae85069
tar.exe -xf "$cache\jre.zip" -C "$bundle\runtime" --strip-components 1
if ($LASTEXITCODE) { throw "JRE extraction failed" }
tar.exe -xf "$cache\ff.zip" -C "$bundle\ffdec"
if ($LASTEXITCODE) { throw "FFDec extraction failed" }
Copy-Item -LiteralPath "$cache\node.exe","$cache\node-license.txt","$cache\apksig.jar",
    "$PSScriptRoot\apply.cjs","$PSScriptRoot\apk.cjs","$PSScriptRoot\tools.cjs",
    "$PSScriptRoot\THIRD-PARTY.md","$PSScriptRoot\..\LICENSE" -Destination $bundle
javac --release 21 -encoding UTF-8 -cp "$bundle\apksig.jar" -d $bundle "$PSScriptRoot\ApkArchive.java" "$PSScriptRoot\PortableSigner.java"
if ($LASTEXITCODE) { throw "Java compilation failed" }
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::CreateFromDirectory($bundle,"$stage\payload.zip")
$exe = "$root\Startpoint-Client-Patch-win-x64.exe"
& "$env:SystemRoot\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /target:winexe /platform:x64 /optimize `
    /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll /reference:System.Windows.Forms.dll /reference:System.Drawing.dll `
    "/resource:$stage\payload.zip,bundle" "/out:$exe" "$PSScriptRoot\Launcher.cs"
if ($LASTEXITCODE) { throw "Launcher compilation failed" }
Get-FileHash -LiteralPath $exe
