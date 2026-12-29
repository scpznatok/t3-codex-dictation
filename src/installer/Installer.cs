using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;



enum Operation { Install, Update, Uninstall }

static class Installer {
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
            throw new SetupError("Choose a folder without symbolic links", "Р’РёР±РµСЂРё РїР°РїРєСѓ РїСЂРѕРіСЂР°РјРё Р±РµР· СЃРёРјРІРѕР»С–С‡РЅРёС… РїРѕСЃРёР»Р°РЅСЊ");
    }

    public static Operation Detect(string folder) {
        if(!Path.IsPathRooted(folder) || folder.StartsWith(@"\\"))throw new SetupError("Choose a local T3 Code folder", "Р’РёР±РµСЂРё Р»РѕРєР°Р»СЊРЅСѓ РїР°РїРєСѓ T3 Code");
        string resources=Path.Combine(folder,"resources");
        foreach(string path in new[]{folder,resources,Path.Combine(folder,Binary),Path.Combine(resources,"app.asar"),Path.Combine(resources,"server.asar")}) Regular(path);
        if(Checksum(Path.Combine(folder,Binary))!="9ddc9f4131ede8045868d3e3741e9d4039fbe894c7219f7ea5468bd6e1f03233" ||
           Checksum(Path.Combine(resources,"app.asar"))!=Payload.App)
            throw new SetupError("Requires T3 Code 0.1.18 for Windows x64", "Р¦СЏ РІРµСЂСЃС–СЏ РїС–РґС‚СЂРёРјСѓС” T3 Code 0.1.18 РґР»СЏ Windows x64");
        string hash=Checksum(Path.Combine(resources,"server.asar"));
        if(hash==Payload.Server)return Operation.Uninstall;
        if(hash==Previous)return Operation.Update;
        if(hash!=Payload.Original)throw new SetupError("The files donвЂ™t match the original version", "Р¤Р°Р№Р»Рё С†С–С”С— РІРµСЂСЃС–С— РІС–РґСЂС–Р·РЅСЏСЋС‚СЊСЃСЏ РІС–Рґ РѕСЂРёРіС–РЅР°Р»Сѓ");
        return Operation.Install;
    }

    public static void Apply(string folder, Operation operation) {
        bool restore = operation == Operation.Uninstall;
        bool update = operation == Operation.Update;
        string exe=Path.Combine(folder,Binary);
        foreach(var proc in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(Binary))) {
            using(proc) {
                if(!proc.HasExited && String.Equals(proc.MainModule.FileName,exe,StringComparison.OrdinalIgnoreCase))
                    throw new SetupError("Quit T3 Code from the system tray and try again", "РџРѕРІРЅС–СЃС‚СЋ Р·Р°РєСЂРёР№ T3 Code, Р·РѕРєСЂРµРјР° РІ С‚СЂРµС—, С– СЃРїСЂРѕР±СѓР№ С‰Рµ СЂР°Р·");
            }
        }
        if(Detect(folder)!=operation)throw new SetupError("Select the folder again to check for changes", "Р’РёР±РµСЂРё РїР°РїРєСѓ РїРѕРІС‚РѕСЂРЅРѕ");
        string file=Path.Combine(folder,"resources","server.asar");
        string backup=file+".codex-dictation.original";
        string stage=file+"."+Guid.NewGuid().ToString("N")+".tmp";
        if(File.Exists(backup)){
            Regular(backup);
            if(Checksum(backup)!=Payload.Original)throw new SetupError("The backup is damaged", "Р РµР·РµСЂРІРЅР° РєРѕРїС–СЏ РїРѕС€РєРѕРґР¶РµРЅР°");
        } else if(restore || update)throw new SetupError("Backup not found", "РќРµ Р·РЅР°Р№РґРµРЅРѕ СЂРµР·РµСЂРІРЅРѕС— РєРѕРїС–С—");
        try {
            if(restore) File.Copy(backup,stage);
            else Patch("server",update ? backup : file,stage);
            string next=restore?Payload.Original:Payload.Server;
            string current = restore ? Payload.Server : update ? Previous : Payload.Original;
            if(Checksum(stage)!=next || Checksum(file)!=current)throw new SetupError("CouldnвЂ™t verify the files", "РќРµ РІРґР°Р»РѕСЃСЏ РїРµСЂРµРІС–СЂРёС‚Рё С„Р°Р№Р»Рё");
            File.Replace(stage,file,File.Exists(backup)?null:backup);
            if(Checksum(file)!=next)throw new SetupError("Verification failed, original saved next to server.asar", "РќРµ РІРґР°Р»РѕСЃСЏ РїРµСЂРµРІС–СЂРёС‚Рё СЂРµР·СѓР»СЊС‚Р°С‚, РѕСЂРёРіС–РЅР°Р» Р·Р±РµСЂРµР¶РµРЅРѕ РїРѕСЂСѓС‡ С–Р· server.asar");
            if(restore && Checksum(backup)==Payload.Original)File.Delete(backup);
        }finally{if(File.Exists(stage))File.Delete(stage);}
    }
}
