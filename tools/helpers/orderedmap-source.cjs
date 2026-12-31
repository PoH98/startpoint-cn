"use strict"

const fs = require("node:fs")
const path = require("node:path")
const { execFileSync } = require("node:child_process")

// Use one source for the entire test. A partial external checkout must fail
// rather than silently mixing it with offline regression fixtures.
const project = path.resolve(__dirname, "../..")
const roots = [path.resolve(project, "../wf-assets-cn")]
if (fs.existsSync(path.join(project, ".git"))) {
    const common = execFileSync("git", ["rev-parse", "--git-common-dir"], {
        cwd: project, encoding: "utf8",
    }).trim()
    roots.push(path.resolve(project, common, "../../wf-assets-cn"))
}
const checkout = roots.find(root => fs.existsSync(root))
const rawRoot = checkout
    ? path.join(checkout, "orderedmap")
    : path.join(__dirname, "../fixtures/orderedmap")
if (!checkout) console.log("Using offline OrderedMap regression fixtures")

module.exports = { rawRoot, offline: !checkout }
