# Scaviar master file

**Read this file first before starting any new round. Update it at the end of every round, in the same commit as the round.**

| | |
|---|---|
| Live version | 4.6 (Round 107, 2 January 2027) |
| In progress | Nothing. Next is Round 108 |
| Live app | https://cjpmaranan.github.io/scaviar/ |
| Last update of this file | 2 January 2027 |

This repo is public. Never write passwords, keys, tokens, folder or script addresses, e-mail addresses, names of people, or anything from a real document in this file.

---

## 1. What the app does and how it is set up

Scaviar is a free, personal document app: scan paper, work on PDFs, sign and send for signature, convert files, and keep everything in the owner's own Google Drive. It runs in the browser and is used from the Home Screen of an iPhone and on a Windows computer. It is measured against CamScanner, Adobe Acrobat, DocuSign, Smallpdf and iLovePDF.

### Parts

| Part | What it is |
|---|---|
| `index.html` | The app: screens, scan clean-up, PDF tools, settings |
| `scan107.js` | Scanner for hard photos: finds the page, flattens it, evens the light, tells print from creases, draws letters whole, keeps cells and bars in their colour. Holds four small networks made for Scaviar (page, print, bends, fills), and a small fast engine written for it (WebAssembly with 128-bit steps). Devices that cannot run that engine use OpenCV, with the same result |
| `cam102.js` | Live camera, auto-capture, warnings before a bad photo |
| `work107.js` | Heavy scanning work beside the screen, by one helper or by two on the same page |
| `read100.js` and `models/` | Text reader for print and handwriting, on the device |
| `find91.js` | Names for scans, and finding words inside scans |
| `sign92.js`, `esign.js` | Signing and the seal |
| `pedit93.js` | Changing words and pictures already in a PDF |
| `page94.js` | Page numbers, watermark, crop, pages per sheet, smaller files |
| `word95.js`, `office95.js` | PDF and scans to Word, Excel, PowerPoint |
| `topdf96.js`, `topdfw96.js`, `topdfs96.js`, `topdfx96.js` | Word, Excel and PowerPoint to PDF |
| `sw.js` | Opens the app from the saved copy, fetches updates quietly, works offline |
| `sign.html`, `share.html`, `form.html` | Public pages for signers, shared links and forms |
| `server/` | Copy of the Google Apps Script server code |

### How it is put together
- **Hosting:** GitHub Pages, from the `main` branch. A push is live in about two minutes.
- **Server:** Google Apps Script, run by the owner's own Google account. A small loader runs the newest server file in the owner's Drive, so server updates need no new setup.
- **Files:** saved in one Scaviar folder in the owner's Google Drive, with a local copy on the device for offline work.
- **Account:** one owner only.
- **Cost:** nothing. Scanning, reading and converting run on the device.
- **Libraries:** OpenCV.js, pdf.js, pdf-lib, jsPDF, ONNX Runtime with PaddleOCR PP-OCRv6 (Apache 2.0), SheetJS, PptxGenJS, JSZip, forge. Tesseract is the spare reader.

### How a release is done
1. Read this file. Look at the error reports the app has saved.
2. Measure how it is now, on test files that were not used for tuning.
3. Build, then run all permanent tests. They are kept outside this repo, because they hold test pictures and files.
4. A changed part gets a new file name and number (`scan106.js` became `scan107.js`). The one before stays for one round, older ones are deleted.
5. Push, compare the published files with the local ones, and test the published version.
6. Update this file.

---

## 2. Every feature that works now (never remove these)

### Scan
- Smart Scan with automatic edges and clean-up, auto-capture, batch mode, and a live outline of the page
- ID Card (front and back on one page), Book Scan (two flattened pages in one shot), ID Photo Maker (1×1, 2×2, passport)
- Photos to PDF, as they are or cleaned up as scans
- Text from Paper or Photo
- Whiteboard, Slides and Screens, Test Paper (coloured pen answers erased)
- Big Paper in Parts, Long Screenshot, Business Card into contacts
- QR codes: scan, read from a picture, make one
- Filters: Original, Magic Color, No Shadow, Lighten, Grayscale, B&W, Whiteboard, Erase Marks, Deep Clean, Slide
- Flattening of bent, folded, curled and crumpled paper, rows and columns
- Shadows, coloured light, creases and stains removed; thin and pale letters kept whole
- Table cells, coloured bars and boxes keep their own even colour, with dark, white or coloured words on them, also dark words on a dark bar
- Strong coloured light (blue, green, orange, purple) is taken out of a page: white paper, black words
- On crumpled paper a dark bar is shown as it was photographed, every word of it, only with even light and its own colour
- On crumpled paper a pale table row or cell is followed by its colour until it really ends, so it is coloured whole
- Much of the broad shade of a deep crease is wiped on crumpled paper (remains stay near print). Thin strokes in it, letters, lines, fills and logos stay
- Two helpers work on one page at the same time, where the device has 4 or more cores and enough memory: one cleans, the other finds coloured cells and ruled lines. The picture is the same as with one, dot for dot
- A pale coloured row that is cut by a hard shadow is followed to its end, on every kind of page
- Pale rows in a dark room and light grey boxes in the shade of a fold keep their own colour, with straight edges
- Resizing, grey, mixing, large medians, finding pieces, straightening and drawing the page flat run in Scaviar's own fast part, with the same numbers as OpenCV
- Smudges left by creases are looked at once more, piece by piece, and wiped when they are surely no print. Pen marks, signatures, letters, digits and dots stay
- Ruled lines of tables and forms stay whole from end to end, also pale ones
- Warnings before the photo: too dark, glare, blurry, too far. Labels for empty, repeated and blurry pages
- Crop by hand, rotate, reorder, page editor, erase, collage, watermark and timestamp
- Unfinished scans are kept if the app closes

### Photo helpers
- Count Things, Measure, Repair an Old Photo, Was It Changed?

### Reading
- Print, handwriting, forms, receipts, posters and dark screens; English and Filipino; offline after the first use
- Searchable PDFs, scans that name themselves, search inside scans with the word marked, Find Words in Older Scans

### Many files at once
- Many Files at Once, My Steps (saved steps), Any File to PDF

### Pages
- Open PDF, Read a PDF (find, dark pages, read aloud), Merge, Split, Extract, Organize, Rotate, Delete
- Compress with before and after, or under a size; Crop; Page Numbers; Header and Footer; Pages per Sheet and booklet; Paper Size
- Flatten, Compare Two Versions, Repair
- Links, forms and bookmarks stay when pages are joined or moved

### Sign and send
- Sign PDF, Fill & Sign, Fill PDF Form, My Signatures
- Send for Signature: several files and people, signing order, approvers, copies, access codes, reminders, end dates, send later, in-person signing, questions, passing on, correcting a sent request, preview as the signer sees it
- Signing Templates, open links with a QR code, sending to many from Excel
- Seal a PDF, Check a Signed File
- Forms with answers, and notifications when someone signs or declines

### Convert
- PDF or scan to Word, Excel, PowerPoint, photos, PNG, text, Markdown and PDF/A
- Word, Excel, PowerPoint, CSV and text to PDF on the device
- Receipts to Excel, Web Page to PDF, Make a PDF Searchable

### Change a PDF
- Edit PDF: real words in the file's own letters, paragraphs that flow again, pictures moved, resized, replaced or saved
- Comments, stamps, drawing, Review Comments, Measure a Drawing
- Find and Replace, Add Links, About a PDF, Bookmarks, Extract images, Translate PDF
- Make a Form, Form Answers to Excel, Fill Forms from Excel

### Protect
- Lock PDF, Remove Password (for a file whose password is known), Redact, Remove Hidden Info

### Ask
- Tell It What to Do, Slides from a Document, Listen to a Document, Solve a Problem, Ask a PDF, Summarize, Quiz, Ask your documents

### Vault, files and settings
- My Vault for IDs and warranties with expiry reminders
- Shared Links with password and expiry, Open in Drive
- Files: folders, starred, recent, search with filters, Recently deleted
- My documents: older documents and spreadsheets, ready to leave as Word, Excel or PDF
- Dark mode, every screen size and sideways, offline work, backup of unfinished work, signed-in devices, notifications, Undo

---

## 3. Rules and decisions, with the reason

| Rule | Reason |
|---|---|
| Documents only: scan, PDF, sign, convert. Design, slides, video, audio, photo editor, gallery, notes, and the Docs and Sheets editors were taken out in Round 76 | Better to be very good at one thing. It also made the app about a third of its size |
| Never remove a working feature unless the owner asks | Each round adds and polishes |
| Everything stays free | It is a personal app |
| The owner's saved work is never deleted, also not work from tools that were taken out | It is his work |
| One owner account | Nobody else needs to sign in |
| Claude is the main developer: it finds the faults and missing tools itself, decides, and gives clear instructions instead of questions | The owner wants results, not a list of choices |
| Each round is a big step, in one go | Small steps were not felt |
| Claude makes its own test files | Collecting files is a burden for the owner |
| One reported fault is looked for in the whole app | The same fault is often in other places |
| Measure before and after, on files not used for tuning, and report honestly what got worse | Otherwise a round can look better than it is |
| Copy what other apps can do, never their logo, artwork or wording | It must stay Scaviar's own |
| Plain words, sentence case, no long dashes; "device", not "phone" | Easy to read, and true on a computer too |
| Two helpers only as a help: when the second is missing, fails or is too slow, the first does all of it. After the app died twice in the middle on one day, the second stays off until the next day | A scan must always come out, also on a small phone |
| One look: shared colours, corner sizes and text sizes; buttons at least 44 px | Calm and easy to tap |
| Work on the device first. Nothing is sent away to scan or read a page | Private, free, and works offline |
| No passwords, keys or user photos in this repo; test pictures stay out as well | The repo is public |
| What is blacked out, drawn on or erased is always read from the finished page | Hidden words must stay hidden |
| Reading repairs never touch codes or phone numbers | A wrong number is worse than an unread one |
| A network that redraws blurry letters was tried and left out (Round 100) | It was read worse, was slower, and could invent letters |
| `index.html` stays under 1,650 KB; heavy parts load only when needed | Fast start |

---

## 4. Bugs fixed and how, so they don't come back

### Scanner
| Fault | Cause and fix | Round |
|---|---|---|
| Big scans with broken colours or missing text | Image memory grew in the middle of a step and old views went stale. Steps are now run again when that happens (`scSafe`). **New steps that hold views of image data must run inside it** | 85 |
| First very big photo was processed twice | Same cause. Memory is set aside first | 86 |
| Blue and green areas turned cyan, black turned grey | Colours were judged without the light. Now judged against the paper | 85 |
| Posters and dark screens ruined by Magic Color | They are recognised and keep their colours | 89 |
| Auto-capture missed turned pages | It looked only at the outline. It now looks at what is on the page | 88 |
| Pages wrongly turned upside down | Now only on clear evidence | 97 |
| Black words turned blue in a shadow | Paper colour is measured in the shadow itself | 97 |
| Leaving while a page was cleaned jumped back to the editor | Every step that opens a screen after a wait checks that you are still there | 98 |
| Thin strokes lost: F read as I, e as c, missing dots | Light evening and sharpening clipped pale strokes. Strokes are now measured on the untouched page | 100 |
| Reading mistakes caused by our own cleaning | Words are read from the flat page before cleaning | 100 |
| Clear numbers and table lines on a grey row were wiped (live in 3.7 to 3.9) | The crease remover trusted the print finder too much. Clear ink, rows of letters and ruled lines are now never wiped, and a word is never half wiped (`prKeep`) | 101 |
| The same photo could give a different scan, with gaps in lines | OpenCV leaves old memory in a new picture, and the fold cleaner filled only a part of it. Every new picture now starts black (`scZero` in the scanner file, also in the helpers beside the screen since 102). **Never count on a new `cv.Mat` being empty elsewhere** | 101 |
| Cells and bars came out white, patchy or in the wrong colour | The light was evened across them. They are now found first and drawn in their own colour (`flMap`, `scFills`) | 101 |
| Half a folded sheet in the shade taken for a grey cell | A fill must end with a clear step on its sides; a shade does not | 101 |
| Pale table lines vanished: only 32% of them were left on 60 real photos | The cleaning took them for creases or shade. They are now found on the flat page and drawn where they are missing (`scRules`). A line must be thin, even, and have others like it. **Places with words never count as a line**, or words get struck through | 102 |
| A page that was too far away was photographed before "Move closer" could show | The warning now holds the photo back at once, also before it is shown (`cam102.js`) | 102 |
| A new function took the name of an older one, and flattening of wavy paper got worse without an error (caught before release) | In one file the last function with a name wins. A test now checks that no name is used twice. **Look for the name before adding a function** | 102 |
| The amount in black on a dark "Total" bar came out faint or was lost | Words on dark and middling bars are now looked for in the colours that show them best, and drawn clearly. Each word is decided as a whole, **so a number is never shown in part** (`flBest`, `flDraw`) | 103 |
| Pages in strong coloured light kept the colour | The light is measured on the paper and taken out before cleaning (`scTint`). Posters and pictures made on a screen are left alone, because their colour is fully even | 103 |
| A bar could spread into the shadow of a hand and cover words (caught before release) | A bar grows only within its own rows, and stops at an edge (`flGrow`) | 103 |
| Half of a dark bar vanished under a shine on crumpled paper (caught before release) | Where both finders are sure of a bar and it is darker than the paper, it is kept whole | 103 |
| Shaded creases were kept as if they were dark bars (caught before release) | Only a place shaped like a printed bar or box is kept this way (`flBars`): equally high all along, or square to its corners | 103 |
| The first scan did its cleaning twice and took twice as long (caught before release) | The memory grew in the middle of the work. Room is now made first (`scRoom`), and full-size pictures leave that memory at once, because it never shrinks | 103 |
| On crumpled paper a shine on a dark bar became a white smear, letters of a word went missing, and a black amount vanished | Word or no word cannot be decided there. Such a bar (weak words, uneven ground, or a crumpled page, `scCrumple`) is drawn from the photo itself, divided by its own ground (`flNat`, `flReal`). All pieces of one bar follow one rule | 104 |
| On crumpled paper a shade was taken for a grey box and covered the words under it | A grey piece that the fill finder does not see as a straight bar or box is no fill there (`flDrop`) | 104 |
| A wiped smudge took the 1 and the 3 of 13.65, and the foot of an E, with it (caught before release) | **Nothing that stands beside a letter or a digit is ever wiped**, and the white rim around a wiped piece never covers other dark strokes (`slWipe`) | 104 |
| A page with many coloured bars was cleaned twice (18 seconds) and took 536 MB | The bar step kept every temporary picture until its end. Each block now gives its memory back at once, so the work runs one time within 268 MB. **Delete temporary pictures at the end of the block, not of the function** | 105 |
| All words on a dark bar could vanish when a strip of white paper lay along its edge | The strip counted as strong words. Only what lies inside the bar counts now, and marks without one trusted word mean: show the bar as photographed (`flTrust`, `flNat`) | 105 |
| A pale cell was coloured only halfway, pale rows broke off in a shadow (crumpled paper) | `flStretch` holds the colour against the paper right above and below, in the same light | 105 |
| A crumpled page under green light stayed all green | A full table left too little bare paper for the rule that knows coloured light. On crumpled paper with one colour all over, half is enough, and the page is made from the one channel that saw the paper best (`scTint`, `scPlain`) | 105 |
| On devices without the fast part, dark bars on a folded page came out washed white (the same fault could appear anywhere by chance since the bars were added) | The last step of the bars read two pictures whose memory had already been given back. They now stay until the end. **A `.data` view is worth nothing after `delete()`**; test r265 overwrites every freed picture at once, so a late reader shows up | 105 |
| A faster way to resize, off by 1 in 0.05% of dots, moved a page corner and cut a word | The fast steps must give the same numbers as OpenCV, dot for dot; test r264 compares 50 of them | 105 |
| A result made while the memory grew could be remembered although it was wrong | Maps, edges and bends are remembered only if the memory did not grow while they were made | 105 |
| Broad dark shade of deep creases stayed as grey patches | The print finder is fooled there, so form decides: shade is broad and only middling dark, print is thin (`scShade`). **Only what is wider than any stroke in the cleaned page may be wiped**, never by darkness alone | 106 |
| While building it, a pale 5 lost its lower half, and an m hanging on a smudge was wiped (caught before release) | Thin strokes are protected first, and the second look at leftovers (`slWipe`, strict) never takes anything beside a letter, whatever its size | 106 |
| Very pale rows turned white in a dark room, grey boxes turned white in the shade of a fold | Each dot of an edge was judged alone and lost in the grain, or the whole shaded area was taken for one fill. What is left over is now held against the paper above and below, and each side is judged by its average (`flSave`) | 106 |
| The helper beside the screen stopped working and the screen froze for 5 seconds (caught before release) | It loads the scanner file whole, but only listed functions of the main page. **A new function that cleaning needs belongs in the scanner file** (`scHold`), and is asked for with `typeof` | 106 |
| A piece of a dark bar was taken for a pale box and its word vanished; on crumpled paper a pale row was cut short (caught before release) | `flSave` takes only pale boxes (lighter than 80%), and stays out of crumpled pages, where `flStretch` follows the rows | 106 |
| Pale rows broke off at the edge of a hard shadow | Light changes in a shadow, colour does not. The row-following of crumpled pages (`flStretch`) now runs on every page | 107 |
| While building it: strips of colour beside neighbouring cells, and a header that lost its colour behind a dark crease (caught before release) | A row steps across another cell of its own colour and paints nothing beside it. A fill above or below is no paper to compare with, unless both sides together still tell | 107 |
| A network that wipes smudges dot by dot was tried and left out | It found more dirt, but also took an arrow, a pen line and a letter at the edge of the page | 104 |

### PDF
| Fault | Cause and fix | Round |
|---|---|---|
| Scanned PDFs had no searchable words | Words are now added at every page rotation | 77 |
| Joining dropped bookmarks, form boxes and links | Page tools were rebuilt to work on the real file | 81 |
| Editing a fillable PDF removed its boxes | The form is carried over | 79 |
| Redacting could miss sideways words | The finished file is read again to check | 79 |
| ₱ and other letters could not be saved | A font that has the letter is added | 78 to 80 |
| Lock garbled picture colours | Colour data is no longer changed | 82 |
| Big books ran out of memory | Pages are handled one by one | 82 |
| Blank pages in the viewer | Newest viewer engine, with the old one as a spare | 83 |
| Coloured patch behind changed words; letters from added fonts came out blank | The words themselves are changed; fonts are added in full | 93 |
| Excel put two columns in one cell | Columns are found from the gaps on the whole page | 95 |
| PowerPoint files that would not open | Hidden codes are taken out | 95 |

### Signing, app and updates
| Fault | Cause and fix | Round |
|---|---|---|
| Finished copy waited for the sender to open the app | Any link of the request can finish it | 92 |
| Next ticked a box for the signer | It only moves now | 92 |
| A new version mixed with an older saved part | Each changed part has a new file name | 84 |
| Search filter button did nothing | A test checks that every button has its tool | 83 |
| A tap that opened a sheet also closed it | The first tap is ignored | 79 |
| Recently deleted stayed on top of other screens | It closes when another screen opens | 77 |

---

## 5. Pending and planned

### Next: Round 108
- What is left of crease shade on badly crumpled paper: narrow dark streaks, and remains beside print
- Grey boxes (without colour) cut by a hard shadow
- More work for the second helper: the page finder and the networks still run one after another

### Known limits
- Very blurred words stay unreadable; deep creases leave small kinks; badly crumpled paper is not read better yet
- A coloured sheet of paper in uneven light can turn white (the Original filter keeps its colour)
- Light cells under strong coloured light can keep a little of that light
- A cell under the edge of a hard shadow can show a patch; light grey boxes cut by a hard shadow can turn white
- About a tenth of the table lines on folded and crumpled paper is still missing
- Very blurred dark words on a dark bar stay unclear, as in the photo
- On badly crumpled paper grey smudges are left, above all those that touch a word
- PDF to Word, Excel, PowerPoint: posters, hard drawings, Arabic and other scripts can come out wrong
- Word, Excel, PowerPoint to PDF: old .doc, .ppt, .odt and .rtf still go through Google
- Pages per Sheet loses links and form boxes
- Was It Changed? shows signs, never proof
- The seal is not from a paid certificate company
- Not built: card payments, SMS, ID checks, team accounts, company-verified certificates, print-shop checks

### Still to be tried by the owner
- On the real iPhone: folded, curled and crumpled paper, small print, tables with grey or coloured rows, a dark "Total" bar, and a page under a coloured lamp
- A converted Word, Excel and PowerPoint file, opened in Microsoft Office
- A real document sent to another person to sign

### Ideas for later
- Compare the same photos with CamScanner side by side
- Posters and timetables to Word
- Words below a longer paragraph move down in Edit PDF

---

## 6. Rounds

| Round | Version | What |
|---|---|---|
| 1 to 75 | | The all-in-one app, its design system, speed, backup and safety |
| 76 | | Scaviar becomes a document app |
| 77 to 80 | | Tools of CamScanner, iLovePDF, Smallpdf, Acrobat and DocuSign |
| 81 to 84 | 2.0 to 2.3 | Page tools rebuilt, 1,177 PDFs tested, new viewer, PDF to Word, Excel and PowerPoint |
| 85 to 89 | 2.4 to 2.8 | Hard photos, wavy paper, books, live camera, new reader |
| 90 to 92 | 2.9 to 3.1 | Names and search in scans, every screen size, signing start to finish |
| 93 to 96 | 3.2 to 3.5 | Changing PDFs, page tools, converting both ways on the device |
| 97 | 3.6 | Own page finder, shadows from the sun |
| 98 | 3.7 | Print finder, creases cleaned |
| 99 | 3.8 | Flatter pages |
| 100 | 3.9 | Small print stays whole |
| 101 | 4.0 | Tables keep their colours, no number is wiped, the same photo always gives the same scan |
| 102 | 4.1 | Table lines whole, scans about 40% faster, "Move closer" works every time |
| 103 | 4.2 | Coloured light taken out, dark words on dark bars readable, table lines more whole |
| 104 | 4.3 | Dark bars on crumpled paper readable, smudges of creases wiped safely |
| 105 | 4.4 | Faster scans, half the memory on full pages, pale rows whole on crumpled paper |
| 106 | 4.5 | Broad crease shade wiped, pale rows in dark rooms and boxes in shade keep their colour |
| 107 | 4.6 | Two helpers on one page: scans about a fifth faster. Pale rows whole under a hard shadow |
