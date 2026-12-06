using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using Newtonsoft.Json;
using NLog;

namespace VRCX
{
    public partial class AppApi
    {
        private static readonly Logger logger = LogManager.GetCurrentClassLogger();

        protected string VrcLaunchArguments = string.Empty;

        public void Init()
        {
        }

        public JsonSerializerSettings JsonSerializerSettings = new JsonSerializerSettings
        {
            Error = delegate (object _, Newtonsoft.Json.Serialization.ErrorEventArgs args)
            {
                args.ErrorContext.Handled = true;
            }
        };

        public int GetColourFromUserID(string userId)
        {
            using var hasher = MD5.Create();
            var hash = hasher.ComputeHash(Encoding.UTF8.GetBytes(userId));
            return (hash[3] << 8) | hash[4];
        }

        public void OpenLink(string url)
        {
            if (string.IsNullOrWhiteSpace(url))
                return;

            if (!Uri.TryCreate(url, UriKind.Absolute, out var uri))
                return;

            if (uri.Scheme != Uri.UriSchemeHttp &&
                uri.Scheme != Uri.UriSchemeHttps)
                return;

            try
            {
                var psi = new ProcessStartInfo
                {
                    FileName = uri.AbsoluteUri,
                    UseShellExecute = true
                };
                Process.Start(psi);
            }
            catch
            {
                logger.Error("Failed to open link: {url}", url);
            }
        }

        public void OpenDiscordProfile(string discordId)
        {
            if (!long.TryParse(discordId, out _))
                throw new Exception("Invalid user ID");

            var uri = $"discord://-/users/{discordId}";
            Process.Start(new ProcessStartInfo(uri)
            {
                UseShellExecute = true
            });
        }

        public void OpenSteamStorePage(int appId)
        {
            Process.Start(new ProcessStartInfo($"steam://openurl/https://store.steampowered.com/app/{appId}/")
            {
                UseShellExecute = true
            });
        }

        public string GetLaunchCommand()
        {
            var command = StartupArgs.LaunchArguments.LaunchCommand;
            StartupArgs.LaunchArguments.LaunchCommand = string.Empty;
            return command;
        }

        public void IPCAnnounceStart()
        {
            IPCServer.Send(new IPCPacket
            {
                Type = "VRCXLaunch",
                MsgType = "VRCXLaunch"
            });
        }

        public void SendIpc(string type, string data)
        {
            IPCServer.Send(new IPCPacket
            {
                Type = "VrcxMessage",
                MsgType = type,
                Data = data
            });
        }

        public string CustomCss()
        {
            var filePath = Path.Join(Program.AppDataDirectory, "custom.css");
            if (File.Exists(filePath))
                return File.ReadAllText(filePath);

            return string.Empty;
        }

        public string CustomScript()
        {
            var filePath = Path.Join(Program.AppDataDirectory, "custom.js");
            if (File.Exists(filePath))
                return File.ReadAllText(filePath);

            return string.Empty;
        }

        public string CurrentCulture()
        {
            var culture = CultureInfo.CurrentCulture.ToString();
            if (string.IsNullOrEmpty(culture))
                culture = "en-US";

            return culture;
        }

        public string CurrentLanguage()
        {
            return CultureInfo.InstalledUICulture.Name;
        }

        public string GetVersion()
        {
            return Program.Version;
        }

        public bool VrcClosedGracefully()
        {
            return LogWatcher.Instance.VrcClosedGracefully;
        }

        public string GetVRChatLaunchArguments()
        {
            return VrcLaunchArguments;
        }

        public Dictionary<string, int> GetColourBulk(List<object> userIds)
        {
            var output = new Dictionary<string, int>();
            foreach (string userId in userIds)
            {
                output.Add(userId, GetColourFromUserID(userId));
            }

            return output;
        }

        public void SetAppLauncherSettings(bool enabled, bool killOnExit, bool runProcessOnce)
        {
            AutoAppLaunchManager.Instance.Enabled = enabled;
            AutoAppLaunchManager.Instance.KillChildrenOnExit = killOnExit;
            AutoAppLaunchManager.Instance.RunProcessOnce = runProcessOnce;
        }

        private const long MaxScreenshotFileSize = 10_000_000;
        private const long MaxAudioFileSize = 50_000_000;
        private const long MaxImageFileSize = 100_000_000;

        private static readonly byte[] PngSignature = { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };

        private static readonly Dictionary<string, (string MimeType, Func<byte[], bool> IsValid)> ImageTypes =
            new(StringComparer.OrdinalIgnoreCase)
            {
                { ".png", ("image/png", IsPng) },
                { ".jpg", ("image/jpeg", IsJpeg) },
                { ".jpeg", ("image/jpeg", IsJpeg) },
                { ".gif", ("image/gif", b => HasBytes(b, 0, "GIF8"u8)) },
                { ".webp", ("image/webp", b => HasBytes(b, 0, "RIFF"u8) && HasBytes(b, 8, "WEBP"u8)) },
                { ".bmp", ("image/bmp", b => HasBytes(b, 0, "BM"u8)) },
                { ".avif", ("image/avif", b => HasBytes(b, 4, "ftypavi"u8)) }
            };

        private static readonly Dictionary<string, Func<byte[], bool>> AudioSignatures =
            new(StringComparer.OrdinalIgnoreCase)
            {
                { ".mp3", IsMp3 },
                { ".wav", b => HasBytes(b, 0, "RIFF"u8) && HasBytes(b, 8, "WAVE"u8) },
                { ".ogg", IsOgg },
                { ".oga", IsOgg },
                { ".opus", IsOgg },
                { ".flac", b => HasBytes(b, 0, "fLaC"u8) },
                { ".m4a", IsMp4 },
                { ".mp4", IsMp4 },
                { ".aac", b => IsAdts(b) || IsMp4(b) },
                { ".webm", IsWebm },
                { ".weba", IsWebm }
            };

        private static bool HasBytes(byte[] bytes, int offset, ReadOnlySpan<byte> expected)
        {
            return bytes.Length >= offset + expected.Length &&
                   bytes.AsSpan(offset, expected.Length).SequenceEqual(expected);
        }

        private static bool IsPng(byte[] b) => HasBytes(b, 0, PngSignature);
        private static bool IsJpeg(byte[] b) => HasBytes(b, 0, new byte[] { 0xFF, 0xD8, 0xFF });
        private static bool IsAdts(byte[] b) => b.Length >= 2 && b[0] == 0xFF && (b[1] & 0xF6) == 0xF0;
        private static bool IsMp3(byte[] b) => HasBytes(b, 0, "ID3"u8) || (b.Length >= 2 && b[0] == 0xFF && (b[1] & 0xE0) == 0xE0);
        private static bool IsOgg(byte[] b) => HasBytes(b, 0, "OggS"u8);
        private static bool IsMp4(byte[] b) => HasBytes(b, 4, "ftyp"u8);
        private static bool IsWebm(byte[] b) => HasBytes(b, 0, new byte[] { 0x1A, 0x45, 0xDF, 0xA3 });

        private static byte[] ReadValidatedFile(string path, long maxSize, Func<string, Func<byte[], bool>> getValidator)
        {
            if (string.IsNullOrEmpty(path))
                return null;

            var fullPath = Path.GetFullPath(path);
            var validator = getValidator(Path.GetExtension(fullPath));
            if (validator == null)
                return null;

            var fileInfo = new FileInfo(fullPath);
            if (!fileInfo.Exists || fileInfo.Length > maxSize)
                return null;

            var bytes = File.ReadAllBytes(fullPath);
            return validator(bytes) ? bytes : null;
        }

        public string GetScreenshotBase64(string path)
        {
            var bytes = ReadValidatedFile(path, MaxScreenshotFileSize, ext =>
                ext.Equals(".png", StringComparison.OrdinalIgnoreCase) ? IsPng : null);

            return bytes == null ? null : Convert.ToBase64String(bytes);
        }

        public string GetImageBase64(string path)
        {
            if (string.IsNullOrEmpty(path) || !ImageTypes.TryGetValue(Path.GetExtension(path), out var imageType))
                return null;

            var bytes = ReadValidatedFile(path, MaxImageFileSize, _ => imageType.IsValid);

            return bytes == null ? null : $"data:{imageType.MimeType};base64,{Convert.ToBase64String(bytes)}";
        }

        public string GetAudioBase64(string path)
        {
            var bytes = ReadValidatedFile(path, MaxAudioFileSize, ext =>
                AudioSignatures.TryGetValue(ext, out var validator) ? validator : null);

            return bytes == null ? null : Convert.ToBase64String(bytes);
        }

        public virtual Task<bool> TryOpenInstanceInVrc(string launchUrl)
        {
            return VRCIPC.Send(launchUrl);
        }
    }
}
