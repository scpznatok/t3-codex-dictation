using System;
using System.Text;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;

enum Operation { Install, Update, Uninstall }

sealed class Target {
    public Overlay Data;
    public readonly string Version, Exe, App, Original, Server, Resource;
    public Target(string version, string exe, string app, string original, string server, string resource) {
        Version = version;
        Exe = exe;
        App = app;
        Original = original;
        Server = server;
        Resource = resource;
    }
}

static class Installer {
    static readonly string Local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
    public static readonly string Official = Path.Combine(Local, "Programs", "t3code");
    public const string Binary = "T3 Code (Beta).exe";
    static string Hex(byte[] data) { return BitConverter.ToString(data).Replace("-", "").ToLowerInvariant(); }
    static string Checksum(string file) {
        using (var sha = new SHA256CryptoServiceProvider())
        using (var input = File.OpenRead(file)) return Hex(sha.ComputeHash(input));
    }

    static Stream Resource(string name) {
        return Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
    }

    static void Patch(string name, string original, string output) {
        using (var patch = new BinaryReader(new GZipStream(Resource(name), CompressionMode.Decompress)))
        using (var source = File.OpenRead(original))
        using (var dest = new FileStream(output, FileMode.CreateNew, FileAccess.Write)) {
            int header = patch.ReadInt32();
            source.Position = patch.ReadInt32();
            if (source.Length - source.Position != patch.ReadInt32()) throw new InvalidDataException();
            dest.Write(patch.ReadBytes(header), 0, header);
            source.CopyTo(dest);
            patch.BaseStream.CopyTo(dest);
        }
    }

    static void Regular(string path) {
        if ((File.GetAttributes(path) & FileAttributes.ReparsePoint)!=0)
            throw new SetupError("Choose a folder without symbolic links", "Вибери папку програми без символічних посилань");
    }

    public static Operation Detect(string folder) {
        Target target;
        return Inspect(folder, out target);
    }

    static string Prefix(int owner) {
        return owner == Overlay.Usage ? ".usage-indicator" : ".codex-dictation";
    }

    static bool Legacy(string id, int owner) {
        if (owner == Overlay.Usage)
            return id == "8eef09b8a3d4e361bb6dfc6afe468fbf77774e4c813804ddfe33b01668c7e802"
                || id == "e356c2c10f9153c1305d8189f46f1ba519ad64ba1ab1feea179b9cdd9324735e";
        return id == "96db0b5ad5e959a98a053f9000b3e7ea48b5187bfe44b9feb211457ab6871b82"
            || id == "d678f6fc1536a82b538209de063cc53d9aadc8e44d0123293ce1fff522ba66dd"
            || id == "ec43a3353198a96907d0ffb5bc8f9f149d07abc75d3938b572a9da61ab269e6d";
    }

    static byte[] Entropy(int owner) {
        return Encoding.ASCII.GetBytes("T3-overlay-v1:" + Payload.Clean + Prefix(owner));
    }

    static string[] Receipt(string path, int owner) {
        if (!File.Exists(path)) return new string[0];
        Regular(path);
        if (new FileInfo(path).Length > 4096) throw Invalid();
        try {
            byte[] bytes = ProtectedData.Unprotect(File.ReadAllBytes(path), Entropy(owner), DataProtectionScope.CurrentUser);
            string[] entries = Encoding.ASCII.GetString(bytes).Split(',');
            if (entries.Length > 2) throw Invalid();
            foreach (string entry in entries)
                if (!System.Text.RegularExpressions.Regex.IsMatch(entry, @"\A[a-f0-9]{64}\z")) throw Invalid();
            return entries;
        } catch (CryptographicException) { throw Invalid(); }
    }

    static SetupError Invalid() {
        return new SetupError("Unverified installation or conflicting changes", "Не вдалося перевірити збірку або виявлено конфлікт змін");
    }

    internal static Operation Inspect(string folder, out Target target) {
        folder = LocalFolder(folder);
        string resources = Resources(folder);
        string file = Path.Combine(resources, "server.asar");
        string exe = Path.Combine(folder, Binary), app = Path.Combine(resources, "app.asar");
        Regular(file); Regular(exe); Regular(app);
        string desktop = Checksum(exe), application = Checksum(app);
        foreach (Target candidate in Payload.Candidates) {
            if (candidate.Exe != desktop || candidate.App != application) continue;
            target = candidate;
            string hash = Checksum(file);
            if (hash == candidate.Original) return Operation.Install;
            if (hash == candidate.Server) return Operation.Uninstall;
        }
        if (desktop != Payload.Exe || application != Payload.App) throw Invalid();
        Overlay data;
        using (var stream = File.OpenRead(file)) data = Overlay.Read(stream);
        foreach (int owner in new[]{Overlay.Voice, Overlay.Usage}) {
            if ((data.Mask & owner) == 0) continue;
            string id = data.Identity(owner);
            string[] entries = Receipt(file + Prefix(owner) + ".receipt", owner);
            if (!Legacy(id, owner) && Array.IndexOf(entries, id) < 0) throw Invalid();
        }
        target = new Target("0.1.18", desktop, application, Payload.Clean, null, null) { Data = data };
        if ((data.Mask & Payload.Owner) == 0) return Operation.Install;
        return data.Current ? Operation.Uninstall : Operation.Update;
    }

    static string LocalFolder(string folder) {
        if (String.IsNullOrEmpty(folder) || folder.Length < 3 || folder[1] != ':' ||
            (folder[2] != '\\' && folder[2] != '/') || !Char.IsLetter(folder[0]) ||
            Array.IndexOf(folder.Split('\\', '/'), "..") >= 0)
            throw new SetupError("Choose a local T3 Code folder", "Вибери локальну папку T3 Code");
        // Windows may provide an 8.3 alias for TEMP. Use one path for all checks and writes.
        return Path.GetFullPath(folder);
    }

    static string Resources(string folder) {
        string resources = Path.Combine(folder, "resources");
        for (var dir = new DirectoryInfo(resources); dir != null; dir = dir.Parent)
            Regular(dir.FullName);
        return resources;
    }

    static void CheckStopped(string folder) {
        string exe = Path.Combine(folder, Binary);
        foreach (var proc in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(Binary))) {
            using (proc) {
                if (!proc.HasExited && String.Equals(Path.GetFullPath(proc.MainModule.FileName), exe, StringComparison.OrdinalIgnoreCase))
                    throw new SetupError("Quit T3 Code from the system tray and try again", "Повністю закрий T3 Code, зокрема в треї, і спробуй ще раз");
            }
        }
    }

    public static void Apply(string folder, Operation operation) {
        folder = LocalFolder(folder);
        string path = Path.Combine(Resources(folder), "server.asar.addons.lock");
        FileStream guard;
        try {
            guard = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None,
                                   4096, FileOptions.DeleteOnClose);
        } catch (IOException) {
            throw new SetupError("Another installer is active or the folder is locked",
                                 "Інший інсталятор працює або папку заблоковано");
        }
        using (guard) ApplyLocked(folder, operation);
    }

    static void ApplyLocked(string folder, Operation operation) {
        CheckStopped(folder);
        bool restore = operation == Operation.Uninstall;
        string file = Path.Combine(folder,"resources","server.asar");
        Regular(file);
        string original = Checksum(file);
        Target target;
        Operation detected = Inspect(folder, out target);
        if (detected != operation && !(restore && detected == Operation.Update)) throw Invalid();
        if (target.Data == null) {
            ApplyCandidate(folder, file, target, restore);
            return;
        }
        string backup = file + Prefix(Payload.Owner) + ".original";
        string receipt = file + Prefix(Payload.Owner) + ".receipt";
        string stage = file + "." + Guid.NewGuid().ToString("N") + ".tmp";
        Overlay data = target.Data;
        const int peer = Overlay.Usage;
        string peerId = (data.Mask & peer) == 0 ? null : data.Identity(peer);
        string previous = detected == Operation.Install ? null : data.Identity(Payload.Owner);
        if (File.Exists(backup)) {
            Regular(backup);
            if (Checksum(backup) != Payload.Clean)
                throw new SetupError("The backup is damaged", "Резервна копія пошкоджена");
        } else if (previous != null) throw new SetupError("Backup not found", "Не знайдено резервної копії");
        Receipt(receipt, Payload.Owner);
        try {
            using (var source = File.OpenRead(file)) {
                if (!File.Exists(backup)) {
                    using (var output = Create(stage+".backup")) data.Write(source,output,0);
                    if (Checksum(stage+".backup") != Payload.Clean) throw Invalid();
                }
                data.SetLocal(!restore);
                using (var output = Create(stage)) data.Write(source,output,data.Mask);
            }
            Overlay verified;
            using (var input = File.OpenRead(stage)) verified = Overlay.Read(input);
            if (verified.Mask != data.Mask || (!restore && !verified.Current) ||
                (peerId != null && peerId != verified.Identity(peer))) throw Invalid();
            string result = Checksum(stage);
            if (verified.Mask == 0 && result != Payload.Clean) throw Invalid();
            if (File.Exists(stage+".backup")) File.Move(stage+".backup",backup);
            if (!restore) {
                // Both identities remain recognizable if replacement is interrupted.
                string ids = data.Identity(Payload.Owner) + (previous == null ? "" : "," + previous);
                byte[] bytes = ProtectedData.Protect(Encoding.ASCII.GetBytes(ids), Entropy(Payload.Owner), DataProtectionScope.CurrentUser);
                using (var output = Create(stage+".receipt")) output.Write(bytes,0,bytes.Length);
                if (File.Exists(receipt)) File.Replace(stage+".receipt",receipt,null);
                else File.Move(stage+".receipt",receipt);
            }
            CheckStopped(folder);
            Regular(backup);
            Regular(file);
            if (Checksum(backup) != Payload.Clean || Checksum(file) != original) throw Invalid();
            File.Replace(stage,file,null);
            if (Checksum(file) != result) throw Invalid();
            if (restore) {
                if (File.Exists(receipt)) File.Delete(receipt);
                File.Delete(backup);
            }
        } finally {
            foreach (string path in new[]{stage,stage+".backup",stage+".receipt"})
                if (File.Exists(path)) File.Delete(path);
        }
    }

    // Other desktop builds retain the standalone, exact-hash delta format.
    static void ApplyCandidate(string folder, string file, Target target, bool restore) {
        string backup = file + ".codex-dictation.original." + target.Version;
        string stage = file + "." + Guid.NewGuid().ToString("N") + ".tmp";
        bool saved = File.Exists(backup);
        if (saved) Verify(backup, target.Original);
        else if (restore) throw Invalid();
        string next = restore ? target.Original : target.Server;
        try {
            if (restore) File.Copy(backup, stage);
            else Patch(target.Resource, file, stage);
            Verify(stage, next);
            CheckStopped(folder);
            Verify(file, restore ? target.Server : target.Original);
            File.Replace(stage, file, saved ? null : backup);
            Verify(file, next);
            Verify(backup, target.Original);
            if (restore) File.Delete(backup);
        } finally {
            if (File.Exists(stage)) File.Delete(stage);
        }
    }

    static void Verify(string path, string expected) {
        Regular(path);
        if (Checksum(path) != expected)
            throw new SetupError("Couldn’t verify the files", "Не вдалося перевірити файли");
    }

    static FileStream Create(string path) {
        return new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None);
    }
}
