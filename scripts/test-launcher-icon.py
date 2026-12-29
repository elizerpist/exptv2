"""Verify that the Android launcher uses the original splash artwork."""
from pathlib import Path
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
MAIN = ROOT / "android/app/src/main"
RES = MAIN / "res"
A = "{http://schemas.android.com/apk/res/android}"


class LauncherIcon(unittest.TestCase):
    def test_launcher_resources(self):
        app = ET.parse(MAIN / "AndroidManifest.xml").find("application")
        for key in ("icon", "roundIcon"):
            self.assertEqual(app.get(A + key), "@mipmap/fluvi_launcher")
        legacy = ET.parse(RES / "mipmap-anydpi/fluvi_launcher.xml")
        self.assertEqual(legacy.findall("item")[-1].get(A + "drawable"), "@drawable/fluvi_brand_mark")
        for api in (26, 33):
            icon = ET.parse(RES / f"mipmap-anydpi-v{api}/fluvi_launcher.xml")
            self.assertEqual(icon.find("background").get(A + "drawable"), "@color/fluvi_launch_background")
            foreground = icon.find("foreground").get(A + "drawable")
            self.assertEqual(foreground, "@drawable/fluvi_launcher_foreground")
            if api >= 33:
                self.assertEqual(icon.find("monochrome").get(A + "drawable"), foreground)
        inset = ET.parse(RES / "drawable-v26/fluvi_launcher_foreground.xml").getroot()
        self.assertEqual(inset.get(A + "drawable"), "@drawable/fluvi_brand_mark")

    def test_splash_artwork(self):
        svg = ET.parse(ROOT / "assets/fluvi/brand/fluvi_mark.svg")
        vector = ET.parse(RES / "drawable/fluvi_brand_mark.xml")
        width, height = (vector.getroot().get(A + "viewport" + axis) for axis in ("Width", "Height"))
        self.assertEqual(svg.getroot().get("viewBox"), f"0 0 {width} {height}")
        source, target = svg.findall("{*}path"), vector.findall("path")
        self.assertEqual(len(source), len(target))
        for path, android in zip(source, target):
            self.assertEqual(path.get("d"), android.get(A + "pathData"))
            fill = path.get("fill")
            if fill.startswith("#"):
                self.assertEqual(fill, android.get(A + "fillColor"))
                continue
            gradient = svg.find(f".//{{*}}linearGradient[@id='{fill[5:-1]}']")
            native = android.find(".//gradient")
            self.assertEqual(gradient.get("gradientUnits"), "userSpaceOnUse")
            self.assertEqual(native.get(A + "type"), "linear")
            for key, prop in zip(("x1", "y1", "x2", "y2"), ("startX", "startY", "endX", "endY")):
                self.assertEqual(gradient.get(key), native.get(A + prop))
            self.assertEqual([(stop.get("offset"), stop.get("stop-color")) for stop in gradient],
                             [(item.get(A + "offset"), item.get(A + "color")) for item in native])


if __name__ == "__main__":
    unittest.main()
