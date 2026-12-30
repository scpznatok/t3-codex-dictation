using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;

enum Operation { Install, Update, Uninstall }

sealed class Target {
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

sealed class IndicatorPair {
    public readonly string Base, Combined, Resource;
    public IndicatorPair(string basis, string combined, string resource) {
        Base = basis;
        Combined = combined;
        Resource = resource;
    }
}

static class Installer {
    const string FirstRelease = "d6849c4a677aee09143161d9ba7085d39b92cac9b210ef090646953bc056cbac";
    const string LastBuild = "d0b2f63938cccecf79364187c96217862cdf524d322cd7f525cbf3be3c67a2af";
    const string Previous = "3590b14bb5d5ef1236db8fc8c5da957de8715e5253366a916a73feb9aea2069c";
    static readonly string Local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
    public static readonly string Official = Path.Combine(Local, "Programs", "t3code");
    public const string Binary = "T3 Code (Beta).exe";
    static string Hex(byte[] data) { return BitConverter.ToString(data).Replace("-", "").ToLowerInvariant(); }
    static string Checksum(string file) {
        using (var sha = SHA256.Create())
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

    static bool CanUpdate(Target target, string hash) {
        return target.Version == "0.1.18" && (hash == Previous || hash == LastBuild || hash == FirstRelease);
    }

    public static Operation Detect(string folder) {
        Target target;
        return Inspect(folder, out target);
    }

    internal static Operation Inspect(string folder, out Target target) {
        string current;
        IndicatorPair pair;
        return Inspect(LocalFolder(folder), out target, out current, out pair);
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

    static IndicatorPair PairFor(string basis) {
        foreach (var pair in Payload.Pairs)
            if (pair.Base == basis) return pair;
        throw new SetupError("No compatible Usage Indicator patch for this version",
                             "Для цієї версії немає сумісного патча Usage Indicator");
    }

    static Operation Inspect(string folder, out Target target, out string current, out IndicatorPair pair) {
        string resources = Resources(folder);
        string file = Path.Combine(resources, "server.asar");
        foreach (string path in new[] {Path.Combine(folder, Binary), Path.Combine(resources, "app.asar"), file})
            Regular(path);
        string exe = Checksum(Path.Combine(folder, Binary));
        string app = Checksum(Path.Combine(resources, "app.asar"));
        current = Checksum(file);
        foreach (Target item in Payload.Targets) {
            if (item.Exe != exe || item.App != app) continue;
            target = item;
            pair = null;
            string basis = current;
            if (item.Version == "0.1.18") {
                foreach (var candidate in Payload.Pairs) {
                    if (candidate.Combined != current) continue;
                    pair = candidate;
                    basis = pair.Base;
                    if (basis != item.Server) PairFor(item.Server);
                    break;
                }
            }
            if (basis == item.Server) return Operation.Uninstall;
            if (basis == item.Original) return Operation.Install;
            if (CanUpdate(item, basis)) return Operation.Update;
        }
        throw new SetupError("Unsupported T3 Code build or modified files", "Непідтримувана збірка T3 Code або змінені файли");
    }

    static void Verify(string path, string expected) {
        Regular(path);
        if (Checksum(path) != expected)
            throw new SetupError("Couldn’t verify the files", "Не вдалося перевірити файли");
    }

    static void CheckBackup(string path, string clean, IndicatorPair peer) {
        if (!File.Exists(path)) throw new SetupError("Backup not found", "Не знайдено резервної копії");
        Regular(path);
        string hash = Checksum(path);
        if (hash == clean) return;
        if (peer != null && hash == peer.Base)
            throw new SetupError("Remove Usage Indicator with its setup and reinstall it with version 0.1.1",
                                 "Видали Usage Indicator його інсталятором і встанови знову через версію 0.1.1");
        throw new SetupError("The backup is damaged", "Резервна копія пошкоджена");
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
        Target target;
        string current;
        IndicatorPair peer;
        Operation detected = Inspect(folder, out target, out current, out peer);
        if (detected != operation && !(detected == Operation.Update && operation == Operation.Uninstall))
            throw new SetupError("Select the folder again to check for changes", "Вибери папку повторно");
        bool restore = operation == Operation.Uninstall;
        string file = Path.Combine(folder, "resources", "server.asar");
        string backup = file + ".codex-dictation.original";
        if (target.Version != "0.1.18") backup += "." + target.Version;
        string other = file + ".usage-indicator.original";
        if (peer != null) CheckBackup(other, target.Original, peer);
        bool create = operation == Operation.Install && !File.Exists(backup);
        if (!create) CheckBackup(backup, target.Original, null);

        string stage = file + "." + Guid.NewGuid().ToString("N") + ".tmp";
        string intermediate = stage + ".dictation";
        string saved = stage + ".backup";
        string clean = create ? (peer == null ? file : other) : backup;
        string next = restore ? target.Original : target.Server;
        bool created = false, replaced = false;
        try {
            // Always reconstruct in canonical order, even when Indicator was first.
            if (peer == null) {
                if (restore) File.Copy(clean, stage);
                else Patch(target.Resource, clean, stage);
            } else {
                var destination = PairFor(next);
                if (!restore) {
                    Patch(target.Resource, clean, intermediate);
                    Verify(intermediate, target.Server);
                }
                Patch(destination.Resource, restore ? clean : intermediate, stage);
                next = destination.Combined;
            }
            Verify(stage, next);
            if (create) {
                File.Copy(clean, saved);
                Verify(saved, target.Original);
                File.Move(saved, backup);
                created = true;
            }
            CheckBackup(backup, target.Original, null);
            if (peer != null) CheckBackup(other, target.Original, peer);
            CheckStopped(folder);
            Verify(file, current);
            File.Replace(stage, file, null);
            replaced = true;
            Verify(file, next);
            if (restore) {
                CheckBackup(backup, target.Original, null);
                File.Delete(backup);
            }
        } finally {
            foreach (string temp in new[] {stage, intermediate, saved})
                if (File.Exists(temp)) File.Delete(temp);
            if (created && !replaced && File.Exists(file) && Checksum(file) == current) {
                CheckBackup(backup, target.Original, null);
                File.Delete(backup);
            }
        }
    }
}
