"""Release-boundary checks: omitted presentations and exact native artifact identity."""
from pathlib import Path
import hashlib, importlib.util, tempfile, unittest
spec=importlib.util.spec_from_file_location('repack',Path(__file__).with_name('repackage-handoff.py'))
repack=importlib.util.module_from_spec(spec);spec.loader.exec_module(repack)

class PackageBoundaryTests(unittest.TestCase):
    def test_contest_media_blocked_even_in_nested_evidence(self):
        for name in ['FRI-0.11.0-demo.mp4','evidence/FRI-0.11.0-slides.pdf','source/Slides.html','slides.pptx','old/demo.mov']:
            with self.subTest(name=name), self.assertRaises(ValueError):
                repack.ensure_no_presentation([name],'test')

    def test_website_build_resources_and_guide_retained(self):
        repack.ensure_no_presentation(['website/assets/fri-film.mp4','assets/widget-walkthrough.webm','FRI-0.11.0-guide.pdf','website/film.js'],'test')

    def test_wrong_mac_binary_rejected_even_if_size_matches(self):
        with tempfile.TemporaryDirectory() as directory:
            file=Path(directory)/'synthetic.dmg';file.write_bytes(b'correct')
            metadata={'artifact':{'bytes':7,'sha256':hashlib.sha256(b'correct').hexdigest()}}
            repack.verify_mac(file,metadata)
            file.write_bytes(b'wrong!!')
            with self.assertRaises(AssertionError):repack.verify_mac(file,metadata)

if __name__=='__main__':unittest.main()
