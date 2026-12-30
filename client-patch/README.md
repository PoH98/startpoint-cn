# CN 1.8.1 客户端一键补丁

## Windows 10 / 11（x64）离线版

1. [下载 Startpoint-Client-Patch-win-x64.exe](https://github.com/PoH98/startpoint-cn/releases/download/client-patch-v1.0.0-beta.1/Startpoint-Client-Patch-win-x64.exe)。无需安装 Node.js、Java、FFDec 或 Android SDK。
2. 把原版 CN 1.8.1 APK 拖到 EXE 上，或双击打开后点击「浏览」。
3. 输入手机能访问的服务器 IP，例如 `192.168.1.10`，按回车。默认使用 `8001` 端口。
4. 等待签名验证完成，点击「打开输出位置」，把 `*-patched.apk` 传到手机安装。

首次运行会在本机解压内置工具。离线版无需联网，不包含游戏或预设签名密钥。请仅使用可信来源的原版 APK。此测试版已使用合成 APK 验证流程，尚未完成原版游戏真机验收。EXE 未进行 Windows 代码签名，可从[发布页面](https://github.com/PoH98/startpoint-cn/releases/tag/client-patch-v1.0.0-beta.1)核对 SHA-256。

## 从源码运行（备选）

1. 将**原版完整 APK** 拖到 **`apply.bat`** 上。若下载的是工具压缩包，先将工具全部解压到同一文件夹。
2. 输入手机能访问的服务器 IP，按回车。比如输入 `192.168.1.10` 即使用默认端口 `8001`。其他端口请填 `192.168.1.10:9000`。
3. 等待提示“签名和对齐验证通过”，把原 APK 旁边的 **`原文件名-patched.apk`** 传到手机安装。

第一次使用需要联网。工具会自动准备缺少的 Node.js、JDK、FFDec 和 Android Build Tools，从官方来源下载并核对 SHA-256。APK 在本机处理。请保留整个工具文件夹。

工具自动从 `assets/` 下的 SWF 导出并修改两份 AS3 配置，重新编译、回读核对、打包、对齐、签名并验签。它会启用 SDK Dummy，跳过雷霆 SDK 登录并连接你的 HTTP 服务。真实支付、推送和实名功能不可用。仅在可信网络中使用。

## 常见问题

- **手机连不上**时，确认服务已启动，手机能访问该端口。电脑和手机在同一局域网时，用电脑的局域网 IP。`127.0.0.1` 指向手机自身。
- **换服或重做**时，重新拖入原版 APK。原文件保持不变，输出重名时会自动加 `-2`、`-3` 等编号。
- **提示签名冲突**时，原版和本地签名版无法直接覆盖安装。请先备份数据，卸载会清除本地应用数据。参见 [Android 应用签名说明](https://developer.android.com/studio/publish/app-signing)。
- **换电脑**时，若要继续使用相同签名，请安全迁移 `%LOCALAPPDATA%\StartpointCN\client-patch\signing` 整个目录。它包含私钥及密码，请保密。删除此目录后生成的新签名无法覆盖旧签名版。
- **下载失败**时，检查能否访问 nodejs.org、GitHub 和 dl.google.com。也可自行安装 Node.js 24、JDK 21、Android Build Tools 35 或更高版本，并设置 `FFDEC_JAR` 指向 FFDec 24.0.1 完整解压目录中的 `ffdec.jar`。
- **找不到配置**时，确认使用的是未修改的 CN 1.8.1 完整 APK。分包、加密或嵌套 SWF 不在自动处理范围内。

## 命令行与手动模式

```bash
node client-patch/apply.cjs "game.apk" 192.168.1.10
bash client-patch/apply.sh "./AS3 Export" 192.168.1.10:8001
```

macOS / Linux 请自行安装上述依赖，将 JDK 加入 PATH，设置 `ANDROID_HOME` 和 `FFDEC_JAR`。自动下载仅支持 Windows x64。

也可以拖入 FFDec 导出的脚本文件夹。文件夹模式只修改 `pinball/config/core/DevConfig.as` 和 `pinball/config/gbits/DevConfig_gf_android.as`，首次修改前保留同名 `.bak` 备份。此模式需要自行导回 SWF、打包和签名。传入两个参数会跳过文件夹模式的确认。

## 构建离线版

在 Windows x64 上安装 JDK 21 或更新版本，从仓库根目录运行 `./client-patch/publish.ps1 -OutputDir "$env:TEMP/StartpointRelease"`。构建脚本使用 Windows 自带的 .NET Framework 编译器，校验依赖摘要后生成单文件 EXE。依赖许可和对应源码见 [THIRD-PARTY.md](./THIRD-PARTY.md)。
