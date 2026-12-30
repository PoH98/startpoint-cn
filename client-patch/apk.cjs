const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const crypto = require("node:crypto")
const { run, tools } = require("./tools.cjs")

const classes = ["pinball.config.core.DevConfig", "pinball.config.gbits.DevConfig_gf_android"]

function sign(dir, cache, tool) {
    const keys = path.join(cache, "signing")
    const store = path.join(keys, "client.p12")
    const password = path.join(keys, "password")
    const pass = "STARTPOINT_KEY_PASSWORD"
    if (!fs.existsSync(keys)) {
        const tmp = fs.mkdtempSync(path.join(cache, "key-"))
        try {
            const secret = crypto.randomBytes(32).toString("hex")
            fs.writeFileSync(path.join(tmp, "password"), secret, { mode: 0o600 })
            run(tmp, tool.keytool, ["-genkeypair", "-keystore", "client.p12", "-storetype", "PKCS12",
                "-storepass:env", pass, "-alias", "client", "-keyalg", "RSA", "-keysize", "3072",
                "-validity", "10000", "-dname", "CN=Startpoint Local Client"], { [pass]: secret })
            fs.renameSync(tmp, keys)
        } finally {
            fs.rmSync(tmp, { recursive: true, force: true })
        }
    }
    if (tool.classpath) {
        return run(dir, tool.java, ["-cp", tool.classpath, "PortableSigner"], {
            [pass]: fs.readFileSync(password, "utf8"), STARTPOINT_KEYSTORE: store,
        })
    }
    const signer = ["-jar", tool.signer]
    run(dir, tool.java, [...signer, "sign", "--ks", store, "--ks-pass", "env:" + pass,
        "--out", "signed.apk", "aligned.apk"], { [pass]: fs.readFileSync(password, "utf8") })
    run(dir, tool.java, [...signer, "verify", "--verbose", "signed.apk"])
}

function publish(file, apk) {
    const prefix = apk.slice(0, -4) + "-patched"
    for (let n = 1; ; n++) {
        const output = prefix + (n === 1 ? "" : "-" + n) + ".apk"
        try {
            fs.copyFileSync(file, output, fs.constants.COPYFILE_EXCL)
            return output
        } catch (error) {
            if (error.code !== "EEXIST") throw error
        }
    }
}

function patchApk(apk, address, { findConfig, prepare, apply }) {
    if (!fs.statSync(apk, { throwIfNoEntry: false })?.isFile()) throw new Error("找不到原版 APK。")
    console.log("[1/5] 准备工具，原 APK 将保持不变…")
    const cache = path.join(process.env.LOCALAPPDATA || os.homedir(), "StartpointCN", "client-patch")
    fs.mkdirSync(cache, { recursive: true, mode: 0o700 })
    const tool = tools(cache)
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "startpoint-"))
    const java = (...args) => run(dir, tool.java, args)
    const archive = (...args) => tool.classpath
        ? java("-cp", tool.classpath, "ApkArchive", ...args)
        : java("ApkArchive.java", ...args)
    const ff = (...args) => java("-Djava.awt.headless=true", "-jar", tool.ffdec, ...args)
    const exportScripts = (swf, folder) => ff("-selectclass", classes.join(","), "-export", "script", folder, swf)
    try {
        console.log("[2/5] 查找游戏脚本…")
        if (!tool.classpath) fs.copyFileSync(path.join(__dirname, "ApkArchive.java"), path.join(dir, "ApkArchive.java"))
        fs.writeFileSync(path.join(dir, "input.path"), apk)
        archive()
        const candidates = fs.readdirSync(dir).filter(name => name.endsWith(".swf"))
        const size = name => fs.statSync(path.join(dir, name)).size
        candidates.sort((a, b) => size(b) - size(a))
        let selected
        for (const swf of candidates) {
            const root = path.join(dir, "export-" + swf.slice(0, -4))
            exportScripts(swf, root)
            if (!fs.existsSync(root) || !fs.readdirSync(root, { recursive: true })
                .some(file => path.basename(file) === "DevConfig_gf_android.as")) continue
            selected = { swf, root }
            break
        }
        if (!selected) throw new Error("找不到游戏配置，请使用未修改的 CN 1.8.1 完整 APK。")
        console.log("[3/5] 修改配置并重新导出核对…")
        const { swf, root } = selected
        const changes = prepare(root, address)
        apply(changes)
        const [core, gf] = findConfig(root)
        ff("-replace", swf, "patched.swf", classes[0], core, classes[1], gf)
        const check = path.join(dir, "check")
        exportScripts("patched.swf", check)
        const [login, api] = findConfig(check).map(file => fs.readFileSync(file, "utf8"))
        if (!/sdkDummy\s*:\s*Boolean\s*=\s*true\s*;/.test(login) ||
            !api.includes(address) || !api.includes('"http"') || api.includes("shijtswygamegf.leiting.com")) {
            throw new Error("回读 SWF 配置失败，未生成 APK。")
        }
        console.log("[4/5] 重新打包并对齐…")
        archive(swf.slice(0, -4))
        if (!tool.classpath) run(dir, tool.zipalign, ["-P", "16", "4", "unsigned.apk", "aligned.apk"])
        console.log("[5/5] 签名并验证 APK…")
        sign(dir, cache, tool)
        if (!tool.classpath) run(dir, tool.zipalign, ["-c", "-P", "16", "4", "signed.apk"])
        return publish(path.join(dir, "signed.apk"), apk)
    } finally {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
    }
}

module.exports = { patchApk, publish }
