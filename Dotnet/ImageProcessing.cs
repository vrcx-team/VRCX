#nullable enable

using System;
using SkiaSharp;

namespace VRCX
{
    public static class ImageProcessing
    {
        private const int PrintWidth = 2048;
        private const int PrintHeight = 1440;
        private const int PrintContentWidth = 1920;
        private const int PrintContentHeight = 1080;
        private const int PrintContentX = 64;
        private const int PrintContentY = 69;

        public static byte[] ResizeToFitLimits(byte[] imageData, bool matchingDimensions, int maxWidth = 2000,
            int maxHeight = 2000, long maxSize = 10_000_000)
        {
            var image = Decode(imageData);
            try
            {
                var width = image.Width;
                var height = image.Height;
                if (width > maxWidth)
                {
                    height = (int)Math.Round(height / (width / (double)maxWidth));
                    width = maxWidth;
                }
                if (height > maxHeight)
                {
                    width = (int)Math.Round(width / (height / (double)maxHeight));
                    height = maxHeight;
                }
                if (width != image.Width || height != image.Height)
                    Replace(ref image, Resize(image, width, height));

                if (matchingDimensions && width != height)
                {
                    var size = Math.Max(width, height);
                    Replace(ref image,
                        DrawOnCanvas(size, size, SKColors.Transparent, image, (size - width) / 2, (size - height) / 2));
                }

                var encoded = EncodePng(image);
                width = image.Width;
                height = image.Height;
                for (var i = 0; i < 250 && encoded.Length > maxSize && width > 25 && height > 25; i++)
                {
                    if (width > height)
                    {
                        var newWidth = width - 25;
                        height = (int)Math.Round(height / (width / (double)newWidth));
                        width = newWidth;
                    }
                    else
                    {
                        var newHeight = height - 25;
                        width = (int)Math.Round(width / (height / (double)newHeight));
                        height = newHeight;
                    }

                    using var resized = Resize(image, width, height);
                    encoded = EncodePng(resized);
                }

                if (encoded.Length > maxSize)
                    throw new Exception("Failed to get image into target filesize.");

                return encoded;
            }
            finally
            {
                image.Dispose();
            }
        }

        public static byte[] ResizePrint(byte[] imageData)
        {
            var image = Decode(imageData);
            try
            {
                if (image.Height > image.Width)
                    Replace(ref image, RotateCounterClockwise(image));

                if (image.Width < PrintContentWidth || image.Height < PrintContentHeight)
                {
                    const double expectedAspectRatio = (double)PrintContentWidth / PrintContentHeight;
                    var aspectRatio = (double)image.Width / image.Height;
                    int width, height, x, y;
                    if (aspectRatio > expectedAspectRatio)
                    {
                        width = PrintContentWidth;
                        height = (int)(width / aspectRatio);
                        x = 0;
                        y = (PrintContentHeight - height) / 2;
                    }
                    else
                    {
                        height = PrintContentHeight;
                        width = (int)(height * aspectRatio);
                        x = (PrintContentWidth - width) / 2;
                        y = 0;
                    }

                    using var scaled = Resize(image, width, height);
                    Replace(ref image,
                        DrawOnCanvas(PrintContentWidth, PrintContentHeight, SKColors.White, scaled, x, y));
                }

                if (image.Width > PrintContentWidth)
                {
                    var newHeight = (int)Math.Round(image.Height / (image.Width / (double)PrintContentWidth));
                    Replace(ref image, Resize(image, PrintContentWidth, newHeight));
                }
                if (image.Height > PrintContentHeight)
                {
                    var newWidth = (int)Math.Round(image.Width / (image.Height / (double)PrintContentHeight));
                    Replace(ref image, Resize(image, newWidth, PrintContentHeight));
                }

                using var print = DrawOnCanvas(PrintWidth, PrintHeight, SKColors.White, image,
                    (PrintWidth - image.Width) / 2, PrintContentY);
                return EncodePng(print);
            }
            finally
            {
                image.Dispose();
            }
        }

        public static byte[]? CropPrint(byte[] imageData)
        {
            using var codec = CreateCodec(imageData);
            if (codec.Info.Width != PrintWidth || codec.Info.Height != PrintHeight)
                return null;

            using var image = Decode(codec);
            using var cropped = new SKBitmap();
            var area = SKRectI.Create(PrintContentX, PrintContentY, PrintContentWidth, PrintContentHeight);
            if (!image.ExtractSubset(cropped, area))
                return null;

            return EncodePng(cropped);
        }

        public static byte[] CreateThumbnail(byte[] imageData, int maxSize)
        {
            using var image = Decode(imageData);
            var scale = Math.Min(1, maxSize / (double)Math.Max(image.Width, image.Height));
            var width = Math.Max(1, (int)Math.Round(image.Width * scale));
            var height = Math.Max(1, (int)Math.Round(image.Height * scale));
            if (width == image.Width && height == image.Height)
                return EncodeJpeg(image);

            using var resized = Resize(image, width, height);
            return EncodeJpeg(resized);
        }

        private static SKCodec CreateCodec(byte[] imageData)
        {
            return SKCodec.Create(new SKMemoryStream(imageData))
                   ?? throw new Exception("Unsupported image format.");
        }

        private static SKBitmap Decode(byte[] imageData)
        {
            using var codec = CreateCodec(imageData);
            return Decode(codec);
        }

        private static SKBitmap Decode(SKCodec codec)
        {
            var isOpaque = codec.Info.AlphaType == SKAlphaType.Opaque;
            var info = new SKImageInfo(codec.Info.Width, codec.Info.Height, SKImageInfo.PlatformColorType,
                isOpaque ? SKAlphaType.Opaque : SKAlphaType.Premul);
            var image = SKBitmap.Decode(codec, info) ?? throw new Exception("Failed to decode image.");
            if (isOpaque)
                return image;

            // An alpha channel that is fully opaque would otherwise be written back out as RGBA, inflating the PNG
            using var pixels = image.PeekPixels();
            if (!pixels.ComputeIsOpaque())
                return image;

            using (image)
                return DrawOnCanvas(image.Width, image.Height, SKColors.White, image, 0, 0);
        }

        private static byte[] EncodePng(SKBitmap image)
        {
            using var data = image.Encode(SKEncodedImageFormat.Png, 100)
                             ?? throw new Exception("Failed to encode image.");
            return data.ToArray();
        }

        private static byte[] EncodeJpeg(SKBitmap image)
        {
            using var data = image.Encode(SKEncodedImageFormat.Jpeg, 80)
                             ?? throw new Exception("Failed to encode image.");
            return data.ToArray();
        }

        private static void Replace(ref SKBitmap image, SKBitmap replacement)
        {
            image.Dispose();
            image = replacement;
        }

        private static SKBitmap Resize(SKBitmap source, int width, int height)
        {
            // Halve first so large downscales average every source pixel instead of skipping some
            var current = source;
            while (current.Width >= width * 2 && current.Height >= height * 2)
            {
                var half = current.Resize(current.Info.WithSize(current.Width / 2, current.Height / 2),
                    new SKSamplingOptions(SKFilterMode.Linear));
                if (current != source)
                    current.Dispose();
                current = half ?? throw new Exception("Failed to resize image.");
            }

            var resized = current.Resize(current.Info.WithSize(width, height),
                new SKSamplingOptions(SKCubicResampler.CatmullRom));
            if (current != source)
                current.Dispose();
            return resized ?? throw new Exception("Failed to resize image.");
        }

        private static SKBitmap RotateCounterClockwise(SKBitmap source)
        {
            var rotated = new SKBitmap(source.Info.WithSize(source.Height, source.Width));
            using var canvas = new SKCanvas(rotated);
            canvas.Clear(SKColors.Transparent);
            canvas.Translate(0, source.Width);
            canvas.RotateDegrees(-90);
            canvas.DrawBitmap(source, 0, 0);
            return rotated;
        }

        private static SKBitmap DrawOnCanvas(int width, int height, SKColor background, SKBitmap image, int x, int y)
        {
            var alphaType = background.Alpha == 255 ? SKAlphaType.Opaque : SKAlphaType.Premul;
            var result = new SKBitmap(new SKImageInfo(width, height, SKImageInfo.PlatformColorType, alphaType));
            using var canvas = new SKCanvas(result);
            canvas.Clear(background);
            canvas.DrawBitmap(image, x, y);
            return result;
        }
    }
}
