using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;

class Launcher : Form {
    static readonly string cache = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "StartpointCN", "client-patch");

    static string Unpack() {
        var assembly = Assembly.GetExecutingAssembly();
        var dir = Path.Combine(cache, "app-" + assembly.ManifestModule.ModuleVersionId.ToString("N"));
        if (Directory.Exists(dir)) return dir;
        Directory.CreateDirectory(cache);
        var temp = Directory.CreateDirectory(dir + "-" + Guid.NewGuid().ToString("N")).FullName;
        try {
            using (var stream = assembly.GetManifestResourceStream("bundle"))
            using (var zip = new ZipArchive(stream, ZipArchiveMode.Read)) zip.ExtractToDirectory(temp);
            try { Directory.Move(temp, dir); }
            catch (IOException) { if (!Directory.Exists(dir)) throw; }
            return dir;
        } finally {
            if (Directory.Exists(temp)) Directory.Delete(temp, true);
        }
    }

    static string Patch(string input, string address, Action<string> progress) {
        if (!input.EndsWith(".apk", StringComparison.OrdinalIgnoreCase) || !File.Exists(input))
            throw new Exception("请先选择原版 APK 文件。");
        if (address.Length == 0 || address.Contains("\"") || address.StartsWith("-"))
            throw new Exception("请输入服务器 IP 或域名。");
        progress("正在准备离线工具，首次运行请稍候…");
        string dir = Unpack();
        var info = new ProcessStartInfo(Path.Combine(dir, "node.exe"),
            "apply.cjs \"" + Path.GetFullPath(input) + "\" \"" + address + "\"") {
            WorkingDirectory = dir, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardOutput = true, RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8
        };
        foreach (var name in new[]{"NODE_OPTIONS", "NODE_PATH", "JAVA_TOOL_OPTIONS", "JDK_JAVA_OPTIONS", "_JAVA_OPTIONS"})
            info.EnvironmentVariables.Remove(name);
        using (var proc = Process.Start(info)) {
            var errors = proc.StandardError.ReadToEndAsync();
            string line, output = "";
            while ((line = proc.StandardOutput.ReadLine()) != null) {
                if (line.StartsWith("[")) progress(line);
                output = line;
            }
            proc.WaitForExit();
            if (proc.ExitCode != 0) throw new Exception(errors.Result.Trim());
            if (!File.Exists(output)) throw new Exception("未找到输出文件。");
            return output;
        }
    }

    [STAThread]
    static int Main(string[] args) {
        if (args.Length == 3 && args[0] == "--cli") {
            Console.SetOut(new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true });
            Console.SetError(new StreamWriter(Console.OpenStandardError(), new UTF8Encoding(false)) { AutoFlush = true });
            try { Console.WriteLine(Patch(args[1], args[2], Console.WriteLine)); return 0; }
            catch (Exception ex) { Console.Error.WriteLine(ex.Message); return 1; }
        }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Launcher(args.Length > 0 ? args[0] : ""));
        return 0;
    }

    TextBox file = new TextBox(), host = new TextBox();
    Label status = new Label();
    Button browse = new Button(), start = new Button(), show = new Button();
    ProgressBar bar = new ProgressBar();
    string output;

    void Place(Control control, string text, int x, int y, int w, int h) {
        control.Text = text;
        control.SetBounds(x, y, w, h);
        Controls.Add(control);
    }

    Launcher(string initial) {
        Text = "Startpoint  ·  客户端补丁";
        AutoScaleDimensions = new SizeF(96, 96);
        AutoScaleMode = AutoScaleMode.Dpi;
        Font = new Font("Microsoft YaHei UI", 10);
        BackColor = Color.White;
        ForeColor = Color.FromArgb(30, 43, 61);
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(554, 410);
        var title = new Label { Font = new Font(Font.FontFamily, 17, FontStyle.Bold) };
        Place(title, "客户端补丁", 26, 18, 240, 40);
        Place(new Label { TextAlign = ContentAlignment.MiddleRight }, "CN 1.8.1    /    离线版", 304, 22, 218, 30);
        Place(new Label(), "原版 APK    ·    可直接拖入窗口", 28, 78, 480, 24);
        Place(file, initial, 30, 106, 396, 30);
        Place(browse, "浏览…", 434, 103, 90, 32);
        Place(new Label(), "服务器 IP 或域名", 28, 151, 490, 24);
        Place(host, "", 30, 180, 494, 30);
        Place(new Label { ForeColor = Color.SlateGray }, "例如 192.168.1.10，默认端口 8001。可填写 IP:端口。", 28, 212, 500, 26);
        Place(status, "生成的 APK 保存在原文件旁边，原文件保持不变。", 28, 254, 498, 34);
        Place(bar, "", 30, 290, 494, 7);
        Place(show, "打开输出位置", 30, 331, 154, 44);
        show.Enabled = false;
        Place(start, "生成签名 APK", 324, 331, 200, 44);
        start.FlatStyle = FlatStyle.Flat;
        start.BackColor = Color.FromArgb(23, 93, 166);
        start.ForeColor = Color.White;
        AllowDrop = true;
        DragEnter += (s, e) => {
            if (start.Enabled && e.Data.GetDataPresent(DataFormats.FileDrop)) e.Effect = DragDropEffects.Copy;
        };
        DragDrop += (s, e) => {
            file.Text = ((string[])e.Data.GetData(DataFormats.FileDrop))[0];
            host.Focus();
        };
        browse.Click += (s, e) => {
            using (var picker = new OpenFileDialog { Filter = "Android APK|*.apk" }) {
                if (picker.ShowDialog() == DialogResult.OK) { file.Text = picker.FileName; host.Focus(); }
            }
        };
        show.Click += (s, e) => Process.Start("explorer.exe", "/select,\"" + output + "\"");
        AcceptButton = start;
        ActiveControl = initial.Length > 0 ? host : file;
        FormClosing += (s, e) => { if (!start.Enabled && e.CloseReason == CloseReason.UserClosing) e.Cancel = true; };
        start.Click += Build;
    }

    async void Build(object sender, EventArgs e) {
        string input = file.Text.Trim().Trim('"'), address = host.Text.Trim();
        start.Enabled = show.Enabled = browse.Enabled = file.Enabled = host.Enabled = false;
        bar.Style = ProgressBarStyle.Marquee;
        bar.Value = 0;
        try {
            output = await Task.Run(() => Patch(input, address, message =>
                Invoke(new Action(() => status.Text = message))));
            status.Text = "已完成签名验证。点击「打开输出位置」查看 APK。";
            bar.Value = 100;
            show.Enabled = true;
        } catch (Exception ex) {
            status.Text = "生成失败。请检查 APK 和服务器地址后重试。";
            MessageBox.Show(this, ex.Message, "客户端补丁", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        } finally {
            bar.Style = ProgressBarStyle.Continuous;
            start.Enabled = browse.Enabled = file.Enabled = host.Enabled = true;
        }
    }
}
