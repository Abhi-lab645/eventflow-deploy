# Accessibility inspection status

The mobile menu had an accessible button name, but activating it did not reveal navigation to visual or accessibility inspection. This blocks keyboard and assistive-technology access to the sidebar on mobile. Login fields, demo switcher and account controls exposed accessible labels in the browser tree. The ticket QR overlay was also inspected: it was reported as a generic container, focus remained on its opener, and Escape did not close it (EF-BUG-008). This is a limited spot check; no WCAG 2.2 AA conformance claim is made. Error announcements, contrast, drag alternatives and broader keyboard paths remain untested.

After concurrent uncommitted changes, the Student mobile drawer did become visible and appeared in the accessibility tree on 2026-11-27 (BR-025). Keyboard focus, Escape, close-button operation and focus restoration were not tested in that pass; EF-BUG-003 stays open pending those checks. The earlier failure remains historical evidence.
