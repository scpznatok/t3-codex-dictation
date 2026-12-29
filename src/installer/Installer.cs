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
        if(!Path.IsPathRooted(folder) || folder.StartsWith(@"\\"))throw new SetupError("Choose a local T3 Code folder", "Вибери локальну папку T3 Code");
        string resources=Path.Combine(folder,"resources");
        foreach(string path in new[]{folder,resources,Path.Combine(folder,Binary),Path.Combine(resources,"app.asar"),Path.Combine(resources,"server.asar")}) Regular(path);
        string exe = Checksum(Path.Combine(folder, Binary));
        string app = Checksum(Path.Combine(resources, "app.asar"));
        string hash = Checksum(Path.Combine(resources, "server.asar"));
        foreach (Target item in Payload.Targets) {
            if (item.Exe != exe || item.App != app) continue;
            target = item;
            if (hash == item.Server) return Operation.Uninstall;
            if (hash == item.Original) return Operation.Install;
            if (CanUpdate(item, hash)) return Operation.Update;
        }
        throw new SetupError("Unsupported T3 Code build or modified files", "Непідтримувана збірка T3 Code або змінені файли");
    }

    public static void Apply(string folder, Operation operation) {
        bool restore = operation == Operation.Uninstall;
        bool update = operation == Operation.Update;
        string exe=Path.Combine(folder,Binary);
        foreach(var proc in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(Binary))) {
            using(proc) {
                if(!proc.HasExited && String.Equals(proc.MainModule.FileName,exe,StringComparison.OrdinalIgnoreCase))
                    throw new SetupError("Quit T3 Code from the system tray and try again", "Повністю закрий T3 Code, зокрема в треї, і спробуй ще раз");
            }
        }
        Target target;
        if(Inspect(folder, out target)!=operation)throw new SetupError("Select the folder again to check for changes", "Вибери папку повторно");
        string file=Path.Combine(folder,"resources","server.asar");
        string backup = file + ".codex-dictation.original";
        if (target.Version != "0.1.18") backup += "." + target.Version;
        string current = update ? Checksum(file) : restore ? target.Server : target.Original;
        if (update && !CanUpdate(target, current)) throw new InvalidDataException();
        string stage=file+"."+Guid.NewGuid().ToString("N")+".tmp";
        if(File.Exists(backup)){
            Regular(backup);
            if(Checksum(backup)!=target.Original)throw new SetupError("The backup is damaged", "Резервна копія пошкоджена");
        } else if(restore || update)throw new SetupError("Backup not found", "Не знайдено резервної копії");
        try {
            if(restore) File.Copy(backup,stage);
            else Patch(target.Resource,update ? backup : file,stage);
            string next=restore?target.Original:target.Server;
            if(Checksum(stage)!=next || Checksum(file)!=current)throw new SetupError("Couldn’t verify the files", "Не вдалося перевірити файли");
            File.Replace(stage,file,File.Exists(backup)?null:backup);
            if(Checksum(file)!=next)throw new SetupError("Verification failed, original saved next to server.asar", "Не вдалося перевірити результат, оригінал збережено поруч із server.asar");
            if(restore && Checksum(backup)==target.Original)File.Delete(backup);
        }finally{if(File.Exists(stage))File.Delete(stage);}
    }
}
