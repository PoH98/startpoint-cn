"use strict"

const fs = require("node:fs")
const path = require("node:path")
const { createInterface } = require("node:readline/promises")
const { isIPv4 } = require("node:net")

const official = "shijtswygamegf.leiting.com"
const sdk = /^([ \t]*public\s+static\s+var\s+sdkDummy\s*:\s*Boolean\s*=\s*)false(?=\s*;)/gm

function server(input) {
    const match = /^(?:http:\/\/)?([a-z0-9.-]+)(?::(\d{1,5}))?\/?$/i.exec(input.trim())
    const host = match?.[1]
    const port = Number(match?.[2] ?? 8001)
    if (!host || host.length > 253 || port < 1 || port > 65535 ||
        (/^[\d.]+$/.test(host) && !isIPv4(host)) ||
        host.split(".").some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))) {
        throw new Error("请输入 IP 或域名，例如 192.168.1.10 或 game.example.com:8001。仅支持 HTTP，请去掉路径。")
    }
    return host + ":" + port
}

function findConfig(root) {
    const matches = []
    function visit(dir) {
        const core = path.join(dir, "core", "DevConfig.as")
        const gf = path.join(dir, "gbits", "DevConfig_gf_android.as")
        if (path.basename(dir) === "config" && path.basename(path.dirname(dir)) === "pinball" &&
            fs.existsSync(core) && fs.existsSync(gf)) {
            matches.push([core, gf])
            return
        }
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (entry.isDirectory() && !entry.isSymbolicLink()) visit(path.join(dir, entry.name))
        }
    }
    if (!fs.statSync(root, { throwIfNoEntry: false })?.isDirectory()) {
        throw new Error("请拖入 FFDec 导出的 AS3 文件夹，不能直接使用 APK 或 SWF。")
    }
    visit(root)
    if (!matches.length) throw new Error("找不到 pinball/config 下的两个配置文件。请用 FFDec 导出 CN 1.8.1 主 SWF 的 AS3 脚本。")
    if (matches.length > 1) throw new Error("找到多份客户端，请只选择其中一个导出目录。")
    return matches[0]
}

function prepare(root, address) {
    const files = findConfig(root).map(file => {
        const backup = file + ".bak"
        const current = fs.readFileSync(file, "utf8")
        const saved = fs.existsSync(backup)
        const original = saved ? fs.readFileSync(backup, "utf8") : current
        return { file, backup, current, saved, original }
    })
    const [core, gf] = files
    if (core.original.match(sdk)?.length !== 1 || !gf.original.includes(official) ||
        gf.original.match(/"https"/g)?.length !== 1) {
        throw new Error("配置内容与原版不符。请重新导出未修改的 CN 1.8.1 脚本到新目录。")
    }
    core.next = core.original.replace(sdk, "$1true")
    const template = gf.original.replace(/"https"/g, '"http"')
    const redirect = host => template.replaceAll(official, host)
    gf.next = redirect(address)
    if (gf.current !== gf.original) {
        const previous = /^[a-z0-9.-]+:\d+/i.exec(gf.current.slice(template.indexOf(official)))?.[0]
        if (!previous || redirect(previous) !== gf.current) {
            throw new Error("服务器配置与备份不一致，请检查手动修改或重新导出。")
        }
    }
    if (core.current !== core.original && core.current !== core.next) {
        throw new Error("登录配置与备份不一致，请检查手动修改或重新导出。")
    }
    return files.filter(item => item.current !== item.next)
}

function apply(changes) {
    for (const item of changes) {
        if (!item.saved) fs.writeFileSync(item.backup, item.original, { flag: "wx" })
    }
    const attempted = []
    try {
        for (const item of changes) {
            attempted.push(item)
            fs.writeFileSync(item.file, item.next)
            if (fs.readFileSync(item.file, "utf8") !== item.next) throw new Error("写入校验失败 " + item.file)
        }
    } catch (error) {
        for (const item of attempted.reverse()) {
            try { fs.writeFileSync(item.file, item.current) }
            catch { console.error("无法自动还原，请检查文件和备份 " + item.backup) }
        }
        throw error
    }
}

async function main(args) {
    if (args.includes("--help") || args.includes("-h")) {
        console.log('node client-patch/apply.cjs "原版 APK 或 AS3 导出目录" [服务器 IP 或域名[:端口]]\n不带参数进入向导。默认端口 8001。')
        return
    }
    if (args.length > 2) throw new Error("参数过多。含空格的目录请用双引号括起来。")
    const ui = createInterface({ input: process.stdin, output: process.stdout })
    const lines = ui[Symbol.asyncIterator]()
    async function ask(prompt) {
        process.stdout.write(prompt)
        const line = await lines.next()
        if (line.done) throw new Error("输入已结束，未修改文件。")
        return line.value
    }
    try {
        console.log("CN 1.8.1 客户端补丁 · 跳过 SDK 登录并连接自己的服务器")
        let folder = args[0] ?? (await ask("1/2 拖入原版 APK 或 AS3 导出文件夹，按回车：")).trim().replace(/^(["'])(.*)\1$/, "$2")
        if (!args[0] && process.platform !== "win32") folder = folder.replace(/\\ /g, " ")
        if (!folder) throw new Error("请选择原版 APK 或 AS3 导出文件夹。")
        const address = server(args[1] ?? await ask("2/2 输入手机能访问的服务器地址（如 192.168.1.10，默认端口 8001）："))
        console.log("服务器 http://" + address)
        if (/\.apk$/i.test(folder)) {
            ui.close()
            const output = require("./apk.cjs").patchApk(path.resolve(folder), address, { findConfig, prepare, apply })
            console.log("签名和对齐验证通过，请将此文件传到手机安装：\n" + output)
            return
        }
        const changes = prepare(path.resolve(folder), address)
        if (!changes.length) return console.log("已应用相同补丁，无需修改。")
        for (const item of changes) console.log("将修改 " + item.file)
        if (args.length < 2 && !/^y(es)?$/i.test((await ask("保留原始 .bak 备份并应用补丁？[y/N] ")).trim())) {
            return console.log("已取消，未修改文件。")
        }
        apply(changes)
        console.log("补丁已写入并校验。请用 FFDec 导回脚本，再重新打包、签名并安装 APK。")
    } finally {
        ui.close()
    }
}

if (require.main === module) main(process.argv.slice(2)).catch(error => {
    console.error("补丁失败：" + error.message)
    process.exitCode = 1
})
module.exports = { server, prepare, apply }
