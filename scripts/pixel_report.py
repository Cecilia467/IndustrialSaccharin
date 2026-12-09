"""无视觉能力下的界面体检：像素统计 + ASCII 缩略图 + 对比度抽样。"""
import sys
from pathlib import Path

from PIL import Image, ImageStat

RAMP = " .:-=+*#%@"

def ascii_preview(image: Image.Image, width: int = 44) -> str:
    grey = image.convert("L")
    ratio = grey.height / grey.width
    height = max(8, int(width * ratio * 0.5))
    small = grey.resize((width, height))
    pixels = list(small.getdata())
    lines = []
    for row in range(height):
        line = "".join(RAMP[min(len(RAMP) - 1, pixels[row * width + col] * len(RAMP) // 256)] for col in range(width))
        lines.append(line)
    return "\n".join(lines)

def main() -> None:
    files = sorted(Path("screenshots").glob("*.png"))
    for path in files:
        image = Image.open(path).convert("RGB")
        stat = ImageStat.Stat(image)
        mean = tuple(round(value) for value in stat.mean)
        colors = image.getcolors(maxcolors=1_000_000) or []
        colors.sort(reverse=True)
        top = [(count, "#%02X%02X%02X" % rgb) for count, rgb in colors[:3]]
        luminance = 0.2126 * mean[0] + 0.7152 * mean[1] + 0.0722 * mean[2]
        print(f"\n=== {path.name} {image.width}x{image.height} 亮度={luminance:.0f} 主色={top}")
        print(ascii_preview(image))

if __name__ == "__main__":
    sys.exit(main())
