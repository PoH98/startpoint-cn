const fs = require("node:fs")
const path = require("node:path")
const crypto = require("node:crypto")
const { spawnSync } = require("node:child_process")

function run(cwd, file, args, extraEnv = {}) {
    const result = spawnSync(file, args, {
        cwd, windowsHide: true, encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
        env: { ...process.env, ...extraEnv },
    })
    if (result.error) throw result.error
    if (result.status !== 0) {
        throw new Error(path.basename(file) + " " + args.slice(0, 2).join(" ") + "\n" +
            (result.stderr + "\n" + result.stdout).trim().slice(-1800))
    }
    return result.stdout
}

function download(cache, name, url, digest) {
    const dest = path.join(cache, name)
    if (fs.existsSync(dest)) return dest
    if (process.platform !== "win32" || process.arch !== "x64") {
        throw new Error("请安装 JDK 21、Android build-tools 并设置 FFDEC_JAR。自动下载仅支持 Windows x64。")
    }
    console.log("首次使用，正在下载并校验 " + name + " …")
    const temp = fs.mkdtempSync(path.join(cache, "download-"))
    try {
        const system = path.join(process.env.SystemRoot, "System32")
        run(temp, path.join(system, "curl.exe"), ["-fsSL", "--proto", "=https", "--retry", "2", "-o", "tools.zip", url])
        const hash = crypto.createHash("sha256").update(fs.readFileSync(path.join(temp, "tools.zip"))).digest("hex")
        if (hash !== digest) throw new Error(name + " 下载校验失败，请稍后重试。")
        fs.mkdirSync(path.join(temp, "tools"))
        run(temp, path.join(system, "tar.exe"), ["-xf", "tools.zip", "-C", "tools"])
        fs.renameSync(path.join(temp, "tools"), dest)
        return dest
    } finally {
        fs.rmSync(temp, { recursive: true, force: true })
    }
}

function tools(cache) {
    const bundle = path.join(__dirname, "runtime")
    if (fs.existsSync(bundle)) {
        return {
            java: path.join(bundle, "bin", "java.exe"),
            keytool: path.join(bundle, "bin", "keytool.exe"),
            ffdec: path.join(__dirname, "ffdec", "ffdec.jar"),
            classpath: __dirname + path.delimiter + path.join(__dirname, "apksig.jar"),
        }
    }
    const exe = process.platform === "win32" ? ".exe" : ""
    const dirs = process.env.PATH.split(path.delimiter).filter(p => path.isAbsolute(p))
    if (process.env.JAVA_HOME) dirs.unshift(path.join(process.env.JAVA_HOME, "bin"))
    let bin = dirs.find(p => ["javac", "keytool", "java"].every(name => fs.existsSync(path.join(p, name + exe))) &&
        Number(spawnSync(path.join(p, "java" + exe), ["-version"], { encoding: "utf8", windowsHide: true })
            .stderr?.match(/version "(\d+)/)?.[1]) >= 17)
    if (!bin) {
        const root = download(cache, "jdk21", "https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.13.1%2B2/OpenJDK21U-jdk_x64_windows_hotspot_21.0.13.1_2.zip",
            "bbebea1469996b276683c9299c227b294f85c847039c82633218186a4ad4fbf2")
        bin = path.join(root, fs.readdirSync(root)[0], "bin")
    }
    const ffdec = process.env.FFDEC_JAR ? path.resolve(process.env.FFDEC_JAR) :
        path.join(download(cache, "ffdec24", "https://github.com/jindrapetrik/jpexs-decompiler/releases/download/version24.0.1/ffdec_24.0.1.zip",
            "c7c1dc24f5da682365411fe9b34a0459e35a31fcaaab13b8f81b55018ae85069"), "ffdec.jar")
    const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT ||
        (process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Android", "Sdk"))
    if (sdk && fs.existsSync(path.join(sdk, "build-tools"))) {
        const root = path.join(sdk, "build-tools")
        for (const version of fs.readdirSync(root).sort((a, b) => a.localeCompare(b, "en", { numeric: true }))) {
            if (parseInt(version) >= 35) dirs.unshift(path.join(root, version))
        }
    }
    const build = dirs.find(p => fs.existsSync(path.join(p, "zipalign" + exe)) &&
        fs.existsSync(path.join(p, "lib", "apksigner.jar"))) ||
        path.join(download(cache, "android35", "https://dl.google.com/android/repository/build-tools_r35_windows.zip",
            "5753c679a1b90bcf6fbc9945a2ce39dfb9e74f1df0831a1e1866ae5b594326f0"), "android-15")
    return {
        java: path.join(bin, "java" + exe), keytool: path.join(bin, "keytool" + exe),
        ffdec, zipalign: path.join(build, "zipalign" + exe), signer: path.join(build, "lib", "apksigner.jar"),
    }
}
module.exports = { run, tools }
