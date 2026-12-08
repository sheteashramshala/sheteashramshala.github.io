// Show the staff area only when it is the top page, never inside another site's frame.
if (self === top) document.getElementById('antiframe').remove(); else top.location = self.location;
