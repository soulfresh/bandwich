- automatic changelog with ai
  - after dropping a new file version into the app, use AI to determine what
    changed
  - maybe create a diff tool for AI to use?
  - AI writes a human readable change log
  - AI also highlights sections/notes that changed so musicians can quickly see
    the changes
  - mucisians should also be able to travel through the file versions
- automatic versioning (no file version in file name required)
  - could ask user to pick the major/minor/patch?
    - possible versioning schema
      - major = new arrangement
      - minor = changes impact multiple players
      - patch = changes impact just one player
    - user may want the version number to include a name like "Tiny Desk Arrangement"
- PDF break up and scroll
  - read the PDF and look for bar line groups (multiple long hirozontal lines of
    at least 4)
  - break the bar lines up by scanning for dark pixels above and below to
    determine where we can get a chunk of bar lines
  - draw all of the bar lines chunks vertically with our own spacing so we can
    scroll them up/down during playback without worrying about the header/footer
    when stacking pages vertically
- custom cloud drive similar to Google Drive
  - users can drop files from their local disk into the cloud drive to upload
    them to bandwich from Finder
- a way to markup notes on lyric only charts for singers?
- auto create lyric only charts from normal lead charts?
