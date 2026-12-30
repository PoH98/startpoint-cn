const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const os = require("node:os")
const { spawnSync } = require("node:child_process")
const { server, prepare, apply } = require("./apply.cjs")

function fixture(t) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "AS3 导出 "))
    t.after(() => fs.rmSync(root, { recursive: true, force: true }))
    const config = path.join(root, "scripts", "pinball", "config")
    const core = path.join(config, "core", "DevConfig.as")
    const gf = path.join(config, "gbits", "DevConfig_gf_android.as")
    for (const file of [core, gf]) fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(core, "  public static var sdkDummy:Boolean = false;\r\n")
    fs.writeFileSync(gf, 'var protocol = "https"; var domain = "shijtswygamegf.leiting.com";')
    return { root, core, gf }
}
const read = file => fs.readFileSync(file, "utf8")

test("address defaults, URLs and invalid input", () => {
    assert.equal(server("192.168.1.10"), "192.168.1.10:8001")
    assert.equal(server("http://example.org:9000/"), "example.org:9000")
    for (const value of ["", "a:0", "a:65536", "https://a", "a/path", "300.0.0.1", "a&b"]) {
        assert.throws(() => server(value))
    }
})

test("wizard cancellation, confirmation, retry and address change", t => {
    const { root, core, gf } = fixture(t)
    const original = read(gf)
    function wizard(answer) {
        const result = spawnSync(process.execPath, [path.join(__dirname, "apply.cjs")], {
            input: '"' + root + '"\n192.168.1.10\n' + answer + '\n', encoding: "utf8",
        })
        assert.equal(result.status, 0, result.stderr)
    }
    wizard("n")
    assert.equal(fs.existsSync(core + ".bak"), false)
    assert.equal(read(gf), original)
    wizard("y")
    assert.match(read(core), /true;\r\n$/)
    assert.equal(read(gf), 'var protocol = "http"; var domain = "192.168.1.10:8001";')
    assert.deepEqual(prepare(root, "192.168.1.10:8001"), [])
    apply(prepare(root, "example.org:9000"))
    assert.match(read(gf), /example.org:9000/)
    assert.equal(read(gf + ".bak"), original)
    fs.appendFileSync(gf, "// manual")
    assert.throws(() => prepare(root, "localhost:8001"))
})

test("invalid or ambiguous exports leave originals alone", t => {
    const { root, core, gf } = fixture(t)
    fs.writeFileSync(gf, "unexpected")
    assert.throws(() => prepare(root, "localhost:8001"), /原版/)
    assert.match(read(core), /false/)
    fs.cpSync(path.join(root, "scripts"), path.join(root, "copy"), { recursive: true })
    assert.throws(() => prepare(root, "localhost:8001"), /多份/)
})

test("second write failure restores the first file", t => {
    const { root, core, gf } = fixture(t)
    const changes = prepare(root, "localhost:8001")
    const write = fs.writeFileSync
    t.mock.method(fs, "writeFileSync", (file, data, options) => {
        if (file === gf && data === changes[1].next) throw new Error("write failed")
        return write(file, data, options)
    })
    assert.throws(() => apply(changes), /write failed/)
    assert.equal(read(core), changes[0].original)
    assert.equal(read(gf), changes[1].original)
})

test("publish never replaces the original or a previous build", t => {
    const { publish } = require("./apk.cjs")
    const { root } = fixture(t)
    const original = path.join(root, "测试 app.APK")
    const signed = path.join(root, "signed.apk")
    fs.writeFileSync(original, "original")
    fs.writeFileSync(signed, "first")
    const first = publish(signed, original)
    fs.writeFileSync(signed, "second")
    const second = publish(signed, original)
    assert.equal(path.basename(first), "测试 app-patched.apk")
    assert.equal(path.basename(second), "测试 app-patched-2.apk")
    assert.equal(read(original), "original")
    assert.equal(read(first), "first")
    assert.equal(read(second), "second")
})

test("missing APK fails before downloading tools", () => {
    const result = spawnSync(process.execPath, [path.join(__dirname, "apply.cjs"), "missing.apk"], {
        input: "192.168.1.10\n", encoding: "utf8",
    })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /找不到原版 APK/)
    assert.doesNotMatch(result.stdout, /准备工具/)
})
