import shutil
import unittest

from jsrun import run_js


def js(expr, **data):
    return run_js("11-slide.js", expr, **data)


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class Spring(unittest.TestCase):
    def test_it_covers_most_of_the_way_early_and_settles_without_overshoot(self):
        at = js("[50, 100, 200].map((ms) => Math.round(window.__vm.slide.progress(ms) * 100))")
        self.assertEqual(at, [43, 79, 98])

    def test_it_starts_at_rest_and_ends_exactly_in_place(self):
        self.assertEqual(js("[-20, 0, window.__vm.slide.DURATION, 5000].map(window.__vm.slide.progress)"), [0, 0, 1, 1])

    def test_it_never_goes_back_or_past_the_end(self):
        steps = js("Array.from({ length: 60 }, (_, i) => window.__vm.slide.progress(i * 10))")
        self.assertEqual(steps, sorted(steps))
        self.assertEqual((steps[0], steps[-1]), (0, 1))


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class Reversal(unittest.TestCase):
    def covered(self, **run):
        return js("window.__vm.slide.covered(run, now)", run=run, now=run.pop("now"))

    def test_hiding_goes_from_uncovered_to_covered(self):
        self.assertEqual(self.covered(start=1000, origin=0, target=1, now=1000), 0)
        self.assertAlmostEqual(self.covered(start=1000, origin=0, target=1, now=1100), 0.79, places=2)
        self.assertEqual(self.covered(start=1000, origin=0, target=1, now=9000), 1)

    def test_showing_goes_the_other_way(self):
        self.assertAlmostEqual(self.covered(start=0, origin=1, target=0, now=100), 0.21, places=2)

    def test_a_slide_reversed_midway_starts_where_the_page_is(self):
        self.assertAlmostEqual(self.covered(start=500, origin=0.43, target=0, now=500), 0.43, places=5)
        self.assertAlmostEqual(self.covered(start=500, origin=0.5, target=0, now=600), 0.105, places=2)


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class Page(unittest.TestCase):
    """covered: 0 = the sidebar is in full view, 1 = the page is over all of it. shift: how far the page's edge travels."""
    def page(self, covered, side, hidden):
        return js("window.__vm.slide.page(covered, { side, hidden, shift: 300 })", covered=covered, side=side, hidden=hidden)

    def test_left_sidebar_hidden_the_page_is_laid_out_over_it_and_starts_beside_it(self):
        self.assertEqual(self.page(0, "left", True), {"transform": "translateX(300px)"})
        self.assertEqual(self.page(0.5, "left", True), {"transform": "translateX(150px)"})
        self.assertEqual(self.page(1, "left", True), {"transform": "translateX(0px)"})

    def test_left_sidebar_shown_the_page_is_laid_out_beside_it_and_starts_over_it(self):
        self.assertEqual(self.page(1, "left", False), {"transform": "translateX(-300px)"})
        self.assertEqual(self.page(0, "left", False), {"transform": "translateX(0px)"})

    def test_right_sidebar_the_page_stays_put_and_is_uncovered_over_the_bar(self):
        for hidden in (True, False):
            self.assertEqual(self.page(0, "right", hidden), {"clipPath": "inset(0px 300px 0px 0px)"})
            self.assertEqual(self.page(0.5, "right", hidden), {"clipPath": "inset(0px 150px 0px 0px)"})
            self.assertEqual(self.page(1, "right", hidden), {"clipPath": "inset(0px 0px 0px 0px)"})


@unittest.skipUnless(shutil.which("node"), "node is needed to test the sidebar's JavaScript")
class Plays(unittest.TestCase):
    def plays(self, **over):
        return js("window.__vm.slide.plays(o)", o={"on": True, "reduced": False, "was": False, "hidden": True, "shift": 300, **over})

    def test_hiding_and_showing_slide(self):
        self.assertTrue(self.plays())
        self.assertTrue(self.plays(was=True, hidden=False))

    def test_the_setting_and_reduced_motion_turn_it_off(self):
        self.assertFalse(self.plays(on=False))
        self.assertFalse(self.plays(reduced=True))

    def test_nothing_slides_at_startup_or_when_the_sidebar_did_not_change(self):
        self.assertFalse(self.plays(was=None))
        self.assertFalse(self.plays(was=True, hidden=True))
        self.assertFalse(self.plays(was=False, hidden=False))

    def test_nothing_slides_when_the_page_does_not_move(self):
        self.assertFalse(self.plays(shift=0))


if __name__ == "__main__":
    unittest.main()
