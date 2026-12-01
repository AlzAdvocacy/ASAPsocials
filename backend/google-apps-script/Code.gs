/**
 * Shared share counter for the AIM Social Post Library, kept in a Google Sheet.
 *
 * Use this when the tool is hosted somewhere that cannot run the Node server
 * in /server (for example GitHub Pages). Setup steps are in README.md in this
 * folder.
 *
 * STATUS: written to the same contract as server/server.js, but not yet run
 * against a live Google Sheet. Test it before launch.
 *
 * The sheet gets one row per post:
 *   Post ID | X | Facebook | LinkedIn | Instagram | Total
 */

var SHEET_NAME = 'Counts';
var PLATFORMS = ['x', 'facebook', 'linkedin', 'instagram', 'bluesky'];
var POST_ID = /^[a-z0-9-]{1,80}$/;
var MAX_POSTS = 500; // stops junk requests from filling the sheet

function sheet_() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = book.insertSheet(SHEET_NAME);
    sheet.appendRow(['Post ID', 'X', 'Facebook', 'LinkedIn', 'Instagram', 'Total']);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function summary_() {
  var rows = sheet_().getDataRange().getValues().slice(1);
  var counts = {};
  var total = 0;
  rows.forEach(function (row) {
    var id = String(row[0]);
    if (!id) return;
    var n = 0;
    for (var i = 1; i <= PLATFORMS.length; i++) n += Number(row[i]) || 0;
    counts[id] = n;
    total += n;
  });
  return { counts: counts, total: total };
}

function reply_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

/** GET: current counts. */
function doGet() {
  return reply_(summary_());
}

/** POST { "postId": "...", "platform": "x" }: add one share, then return current counts. */
function doPost(e) {
  var data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply_({ error: 'Send { "postId": "...", "platform": "..." }.' });
  }
  var postId = String(data.postId || '');
  var column = PLATFORMS.indexOf(String(data.platform || ''));
  if (!POST_ID.test(postId) || column === -1) {
    return reply_({ error: 'Unknown post or platform.' });
  }

  // One request at a time, so two advocates posting together are both counted.
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = sheet_();
    var ids = sheet.getRange(1, 1, sheet.getLastRow(), 1).getValues().map(function (r) { return String(r[0]); });
    var rowIndex = ids.indexOf(postId) + 1; // 0 when not found
    if (!rowIndex) {
      if (ids.length - 1 >= MAX_POSTS) return reply_({ error: 'Too many posts.' });
      sheet.appendRow([postId, 0, 0, 0, 0, 0]);
      rowIndex = sheet.getLastRow();
      sheet.getRange(rowIndex, 6).setFormula('=SUM(B' + rowIndex + ':E' + rowIndex + ')');
    }
    var cell = sheet.getRange(rowIndex, column + 2);
    cell.setValue((Number(cell.getValue()) || 0) + 1);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return reply_(summary_());
}
