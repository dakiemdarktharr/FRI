"""Application source boundaries: no website, media, profiles or unsafe paths."""
import importlib.util
from pathlib import Path
import unittest
import sys

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('submission', Path(__file__).with_name('package-source-submission.py'))
submission = importlib.util.module_from_spec(spec)
spec.loader.exec_module(submission)


class SubmissionTests(unittest.TestCase):
    def test_website_and_contest_media_cannot_slip_in(self):
        submission.check_paths({'docs/fri_design_guidebook.pdf', 'apple/UITests/Fixtures/import-text.pdf'})
        for name in ['website/assets/ocean-loop.mp4', 'website/build.mjs', 'FRI-website.html', 'FRI-0.11.0-demo.mp4', 'FRI-0.11.0-slides.pdf', 'pitch.pptx', 'delivery.zip', 'app.exe', 'app.dmg', 'output/movie.html']:
            with self.subTest(name=name), self.assertRaises(ValueError):
                submission.allowed_path(name)

    def test_shared_application_inputs_stay_included(self):
        for name in ['preview/build.mjs', 'preview/app.js', 'index.html', 'desktop/main.cjs', 'apple/project.yml', 'mobile/package.json', 'extension/content.js', 'brand/fri-mark.svg', 'integrations/spotify.cjs']:
            with self.subTest(name=name):
                self.assertFalse(submission.excluded_path(name))
                submission.allowed_path(name)

    def test_portable_paths_prevent_traversal_and_case_collisions(self):
        for names in [['../README.md'], ['/README.md'], ['D:/README.md'], ['a\\b'], ['a//b'], ['README.md', 'readme.md'], ['node_modules/a.js']]:
            with self.subTest(names=names), self.assertRaises(ValueError):
                submission.check_paths(names)

    def test_resource_symlink_target_must_be_included_and_contained(self):
        names = {'apple/Resources/app.js', 'preview/app.js'}
        submission.check_symlink('apple/Resources/app.js', b'../../preview/app.js', names)
        for target in [b'../../../outside', b'../../preview/missing.js', b'C:/secret', b'/secret']:
            with self.subTest(target=target), self.assertRaises(ValueError):
                submission.check_symlink('apple/Resources/app.js', target, names)

    def test_readme_must_be_self_contained_and_cover_declarations(self):
        headings = 'Cách chạy Công nghệ Tài sản có sẵn Thư viện mã nguồn mở Công cụ AI\n'
        submission.check_readme((headings + '[docs](docs/guide.md)').encode(), {'docs/guide.md'})
        with self.assertRaises(ValueError):
            submission.check_readme((headings + '[old output](output/missing.json)').encode(), {'docs/guide.md'})
        with self.assertRaises(ValueError):
            submission.check_readme(b'# FRI', {'README.md'})

    def test_known_credentials_and_private_profiles_are_rejected(self):
        for name, data in [('desktop/.env.day', b'private'), ('source.js', ('sk-' + 'x' * 48).encode()), ('profiles/state.json', b'{}')]:
            with self.subTest(name=name), self.assertRaises(ValueError):
                submission.pkg.audit(name, data)


if __name__ == '__main__':
    unittest.main()
