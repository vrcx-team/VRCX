using System;
using System.Collections.Concurrent;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using Newtonsoft.Json.Serialization;

namespace VRCX;

public partial class AppApi
{
    [GeneratedRegex(@"\\Prints\\|\\Stickers\\|\\Emoji\\", RegexOptions.IgnoreCase, "en-US")]
    private static partial Regex ScreenshotRegex();

    private const int ThumbnailSize = 320;
    private const int MaxCachedThumbnails = 2000;
    private static readonly ConcurrentDictionary<string, string> ThumbnailCache = new();

    public string GetScreenshotFolderFiles(string path)
    {
        var folder = Path.GetDirectoryName(path);
        if (string.IsNullOrEmpty(folder) || !Directory.Exists(folder))
            return "[]";

        return JsonConvert.SerializeObject(Directory.GetFiles(folder, "*.png"));
    }

    public Task<string> GetScreenshotThumbnail(string path)
    {
        return Task.Run(() =>
        {
            if (string.IsNullOrEmpty(path) || !ImageTypes.TryGetValue(Path.GetExtension(path), out var imageType))
                return null;

            try
            {
                var cacheKey = $"{path}|{File.GetLastWriteTimeUtc(path).Ticks}";
                if (ThumbnailCache.TryGetValue(cacheKey, out var cached))
                    return cached;

                var bytes = ReadValidatedFile(path, MaxImageFileSize, _ => imageType.IsValid);
                if (bytes == null)
                    return null;

                var thumbnail = ImageProcessing.CreateThumbnail(bytes, ThumbnailSize);
                var dataUrl = $"data:image/jpeg;base64,{Convert.ToBase64String(thumbnail)}";
                if (ThumbnailCache.Count >= MaxCachedThumbnails)
                    ThumbnailCache.Clear();
                ThumbnailCache[cacheKey] = dataUrl;
                return dataUrl;
            }
            catch (Exception ex)
            {
                logger.Error(ex, "Failed to create thumbnail for {0}", path);
                return null;
            }
        });
    }

    public string GetExtraScreenshotData(string path, bool carouselCache)
    {
        var fileName = Path.GetFileNameWithoutExtension(path);
        var metadata = new JObject();

        if (!File.Exists(path) || !path.EndsWith(".png", StringComparison.OrdinalIgnoreCase))
            return null;

        var folder = Path.GetDirectoryName(path);
        var files = Directory.GetFiles(folder, "*.png");

        // Add previous/next file paths to metadata so the screenshot viewer carousel can request metadata for next/previous images
        if (carouselCache)
        {
            var index = Array.IndexOf(files, path);
            var previousFolderFiles = GetAdjacentFolderScreenshots(folder, -1);
            var nextFolderFiles = GetAdjacentFolderScreenshots(folder, 1);

            AddIfSet("previousFilePath", index > 0 ? files[index - 1] : previousFolderFiles?[^1]);
            AddIfSet("nextFilePath", index < files.Length - 1 ? files[index + 1] : nextFolderFiles?[0]);
            AddIfSet("previousFolderFilePath", previousFolderFiles?[0]);
            AddIfSet("nextFolderFilePath", nextFolderFiles?[0]);
        }

        void AddIfSet(string key, string value)
        {
            if (value != null)
                metadata.Add(key, value);
        }

        // Neighbours are returned even for unreadable files so the carousel can skip past them
        try
        {
            using var png = new PNGFile(path, false);
            metadata.Add("fileResolution", PNGHelper.ReadResolution(png));
        }
        catch (Exception ex)
        {
            logger.Error(ex, "Failed to read screenshot {0}", path);
            return metadata.ToString(Formatting.Indented);
        }

        var creationDate = File.GetCreationTime(path);
        metadata.Add("creationDate", creationDate.ToString("yyyy-MM-dd HH:mm:ss"));

        var fileSizeBytes = new FileInfo(path).Length;
        metadata.Add("fileSizeBytes", fileSizeBytes.ToString());
        metadata.Add("fileName", fileName);
        metadata.Add("filePath", path);
        metadata.Add("fileSize", $"{(fileSizeBytes / 1024f / 1024f).ToString("0.00")} MB");

        return metadata.ToString(Formatting.Indented);
    }

    private static readonly string[] NonScreenshotFolders = ["Prints", "Stickers", "Emoji"];

    // Only walks sibling folders inside the VRChat photos folder or a Prints/Stickers/Emoji folder, e.g. 2026-08 -> 2026-09
    private string[] GetAdjacentFolderScreenshots(string folder, int direction)
    {
        var photosRoot = Path.TrimEndingDirectorySeparator(Path.GetFullPath(GetVRChatPhotosLocation()));
        var parent = Path.GetDirectoryName(folder);
        if (parent == null)
            return null;
        if (!IsSameOrSubfolder(parent, photosRoot) &&
            !NonScreenshotFolders.Contains(Path.GetFileName(parent), StringComparer.OrdinalIgnoreCase))
            return null;

        var folders = Directory.GetDirectories(parent)
            .Where(x => !NonScreenshotFolders.Contains(Path.GetFileName(x), StringComparer.OrdinalIgnoreCase))
            .Order(StringComparer.OrdinalIgnoreCase)
            .ToArray();
        var index = Array.FindIndex(folders, x => string.Equals(x, folder, StringComparison.OrdinalIgnoreCase));
        if (index < 0)
            return null;

        for (var i = index + direction; i >= 0 && i < folders.Length; i += direction)
        {
            var files = Directory.GetFiles(folders[i], "*.png");
            if (files.Length > 0)
                return files;
        }

        return null;
    }

    private static bool IsSameOrSubfolder(string path, string folder)
    {
        return path.Equals(folder, StringComparison.OrdinalIgnoreCase) ||
               path.StartsWith(folder + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase);
    }

    public string GetScreenshotMetadata(string path)
    {
        if (string.IsNullOrEmpty(path))
            return null;


        var metadata = ScreenshotHelper.GetScreenshotMetadata(path);

        if (metadata == null)
        {
            var obj = new JObject
            {
                { "sourceFile", path },
                { "error", "Screenshot contains no metadata." }
            };

            return obj.ToString(Formatting.Indented);
        }
        ;

        if (metadata.Error != null)
        {
            var obj = new JObject
            {
                { "sourceFile", path },
                { "error", metadata.Error }
            };

            return obj.ToString(Formatting.Indented);
        }

        return JsonConvert.SerializeObject(metadata, Formatting.Indented, new JsonSerializerSettings
        {
            ContractResolver = new DefaultContractResolver
            {
                NamingStrategy = new CamelCaseNamingStrategy() // This'll serialize our .net property names to their camelCase equivalents. Ex; "FileName" -> "fileName"
            }
        });
    }

    public string FindScreenshotsBySearch(string searchQuery, int searchType = 0)
    {
        var stopwatch = new Stopwatch();
        stopwatch.Start();

        var searchPath = GetVRChatPhotosLocation();
        var screenshots = ScreenshotHelper.FindScreenshots(searchQuery, searchPath, (ScreenshotHelper.ScreenshotSearchType)searchType);

        JArray json = new JArray();

        foreach (var screenshot in screenshots)
        {
            json.Add(screenshot.SourceFile);
        }

        stopwatch.Stop();

        logger.Info($"FindScreenshotsBySearch took {stopwatch.ElapsedMilliseconds}ms to complete.");

        return json.ToString();
    }

    public string GetLastScreenshot()
    {
        // Get the last screenshot taken by VRChat
        var path = GetVRChatPhotosLocation();
        if (!Directory.Exists(path))
            return null;

        // exclude folder names that contain "Prints", "Stickers" or "Emoji"
        var imageFiles = Directory.GetFiles(path, "*.png", SearchOption.AllDirectories)
            .Where(x => !ScreenshotRegex().IsMatch(x));
        var lastScreenshot = imageFiles.OrderByDescending(Directory.GetCreationTime).FirstOrDefault();

        return lastScreenshot;
    }

    public string GetLastUGCImage(string ugcFolderPath, string category)
    {
        if (!NonScreenshotFolders.Contains(category, StringComparer.OrdinalIgnoreCase))
            return null;

        var path = Path.Join(GetUGCPhotoLocation(ugcFolderPath), category);
        if (!Directory.Exists(path))
            return null;

        return Directory.GetFiles(path, "*.png", SearchOption.AllDirectories)
            .OrderByDescending(File.GetCreationTime)
            .FirstOrDefault();
    }

    public bool DeleteScreenshotMetadata(string path)
    {
        if (string.IsNullOrEmpty(path) || !File.Exists(path) || !path.EndsWith(".png"))
            return false;

        try
        {
            ScreenshotHelper.DeleteTextMetadata(path, true);
            return true;
        }
        catch (Exception ex)
        {
            logger.Error(ex, "Failed to delete screenshot metadata for {0}", path);
            return false;
        }
    }

    public void DeleteAllScreenshotMetadata()
    {
        var path = GetVRChatPhotosLocation();
        if (!Directory.Exists(path))
            return;

        var imageFiles = Directory.GetFiles(path, "*.png", SearchOption.AllDirectories);
        foreach (var file in imageFiles)
        {
            try
            {
                ScreenshotHelper.DeleteTextMetadata(file, true);
            }
            catch (Exception ex)
            {
                logger.Error(ex, "Failed to delete screenshot metadata for {0}", file);
            }
        }
    }
}
