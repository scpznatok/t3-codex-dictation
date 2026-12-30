using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Globalization;

// Slot order and layout are a property of the T3 build, not an add-on release.
sealed class Overlay {
    public const int Voice = 1, Usage = 2;
    const int MaxTail = 64 * 1024 * 1024;
    static readonly string[] Templates = new string[4];
    static readonly byte[][] Embedded = new byte[11][];
    static readonly Regex Slot = new Regex("\"@slot([0-9]+)@\"");
    static readonly Encoding Utf8 = new UTF8Encoding(false, true);
    readonly byte[][] files = new byte[11][];
    public int Mask;
    public int Offset;
    public string Identity(int owner) {
        using (var data = new MemoryStream()) {
            for (int i = 0; i < files.Length; i++) {
                if (Owner(i) != owner) continue;
                byte[] bytes = files[i];
                data.Write(BitConverter.GetBytes(bytes.Length), 0, 4);
                data.Write(bytes, 0, bytes.Length);
            }
            return Hash(data.ToArray());
        }
    }

    static int Owner(int index) { return index < 8 ? Voice : Usage; }
    static byte[] ReadBlob(BinaryReader reader) {
        int n = reader.ReadInt32();
        Require(n > 0 && n <= MaxTail);
        byte[] result = reader.ReadBytes(n);
        Require(result.Length == n);
        return result;
    }
    static Overlay() {
        using (var input = Assembly.GetExecutingAssembly().GetManifestResourceStream("overlay"))
        using (var reader = new BinaryReader(new GZipStream(input, CompressionMode.Decompress))) {
            for (int i = 0; i < 4; i++) Templates[i] = Utf8.GetString(ReadBlob(reader));
            for (int i = 0; i < Embedded.Length; i++)
                if (Owner(i) == Payload.Owner) Embedded[i] = ReadBlob(reader);
        }
    }
    public void SetLocal(bool enabled) {
        for (int i = 0; i < files.Length; i++)
            if (Owner(i) == Payload.Owner) files[i] = enabled ? Embedded[i] : null;
        Mask = enabled ? Mask | Payload.Owner : Mask & ~Payload.Owner;
    }
    public bool Current {
        get {
            for (int i = 0; i < files.Length; i++)
                if (Owner(i) == Payload.Owner && Hash(files[i]) != Hash(Embedded[i])) return false;
            return true;
        }
    }
    static void Require(bool valid) {
        if (!valid) throw new SetupError("Unknown or damaged T3 archive", "Невідомий або пошкоджений архів T3");
    }
    static string Hex(byte[] bytes) { return BitConverter.ToString(bytes).Replace("-", "").ToLowerInvariant(); }
    static string Hash(byte[] data) {
        using (var sha = new SHA256CryptoServiceProvider()) return Hex(sha.ComputeHash(data));
    }
    static string Node(byte[] data, int offset) {
        const int block = 4194304;
        var blocks = new StringBuilder();
        using (var sha = new SHA256CryptoServiceProvider()) {
            for (int i = 0; i < data.Length; i += block) {
                if (i != 0) blocks.Append(',');
                blocks.Append('"').Append(Hex(sha.ComputeHash(data, i, Math.Min(block, data.Length-i)))).Append('"');
            }
        }
        return string.Format(CultureInfo.InvariantCulture,
            "{{\"size\":{0},\"offset\":\"{1}\",\"integrity\":{{\"algorithm\":\"SHA256\",\"hash\":\"{2}\",\"blockSize\":4194304,\"blocks\":[{3}]}}}}",
            data.Length, offset, Hash(data), blocks);
    }
    byte[] Header(int mask) {
        int offset = Payload.Length;
        string[] nodes = new string[files.Length];
        for (int i = 0; i < files.Length; i++) {
            if ((mask & Owner(i)) == 0) continue;
            nodes[i] = Node(files[i], offset);
            offset += files[i].Length;
            Require(offset - Payload.Length <= MaxTail);
        }
        byte[] json = Utf8.GetBytes(Slot.Replace(Templates[mask], m => nodes[int.Parse(m.Groups[1].Value)]));
        int aligned = (json.Length + 3) & ~3;
        using (var data = new MemoryStream())
        using (var writer = new BinaryWriter(data)) {
            writer.Write(4); writer.Write(aligned+8); writer.Write(aligned+4); writer.Write(json.Length);
            writer.Write(json); writer.Write(new byte[aligned-json.Length]);
            return data.ToArray();
        }
    }
    // Parse only the size field at known slots. Rebuild and compare the entire header
    // before accepting offsets, paths, integrity blocks or any other metadata.
    public static Overlay Read(Stream stream) {
        var result = new Overlay();
        stream.Position = 0;
        using (var reader = new BinaryReader(stream, Utf8, true)) {
            Require(reader.ReadInt32() == 4);
            int size = reader.ReadInt32();
            Require(size >= 8 && size < 4*1024*1024 && stream.Length >= size+8+Payload.Length);
            result.Offset = size + 8;
            Require(reader.ReadInt32() == size-4);
            int count = reader.ReadInt32();
            Require(count > 0 && count <= size-8 && size-8-count < 4);
            string json = Encoding.ASCII.GetString(reader.ReadBytes(count));
            result.Mask = (json.Contains("\"codex-lab.js\":") ? Voice : 0) |
                          (json.Contains("\"usage-indicator.js\":") ? Usage : 0);
            int[] lengths = new int[11];
            int delta = 0;
            foreach (Match m in Slot.Matches(Templates[result.Mask])) {
                int start = m.Index + delta;
                Require(start >= 0 && start + 10 < json.Length);
                int comma = json.IndexOf(',', start);
                int end = json.IndexOf("]}}", start, StringComparison.Ordinal);
                int length;
                Require(comma > start+8 && comma < start+20 && end > comma && end-start < 4096);
                Require(int.TryParse(json.Substring(start+8, comma-start-8), NumberStyles.None, CultureInfo.InvariantCulture, out length));
                Require(length > 0 && length <= MaxTail);
                lengths[int.Parse(m.Groups[1].Value)] = length;
                delta += end+3-start-m.Length;
            }
            Require(stream.Length <= result.Offset + Payload.Length + MaxTail);
            stream.Position = result.Offset + Payload.Length;
            for (int i = 0; i < lengths.Length; i++) {
                if (lengths[i] == 0) continue;
                Require(lengths[i] <= stream.Length-stream.Position);
                result.files[i] = reader.ReadBytes(lengths[i]);
            }
            Require(stream.Position == stream.Length);
            stream.Position = 0;
            Require(Hash(reader.ReadBytes(result.Offset)) == Hash(result.Header(result.Mask)));
            result.CopyBase(stream, Stream.Null);
        }
        return result;
    }
    void CopyBase(Stream input, Stream output) {
        input.Position = Offset;
        using (var sha = new SHA256CryptoServiceProvider()) {
            byte[] buffer = new byte[131072];
            int remaining = Payload.Length;
            while (remaining > 0) {
                int n = input.Read(buffer, 0, Math.Min(remaining, buffer.Length));
                Require(n > 0);
                sha.TransformBlock(buffer,0,n,null,0);
                output.Write(buffer,0,n);
                remaining -= n;
            }
            sha.TransformFinalBlock(new byte[0],0,0);
            Require(Hex(sha.Hash) == Payload.BaseHash);
        }
    }
    public void Write(Stream input, Stream output, int mask) {
        byte[] header = Header(mask);
        output.Write(header,0,header.Length);
        CopyBase(input,output);
        for (int i = 0; i < files.Length; i++)
            if ((mask & Owner(i)) != 0) output.Write(files[i],0,files[i].Length);
    }
}
