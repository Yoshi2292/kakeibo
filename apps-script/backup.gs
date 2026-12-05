/**
 * 家計簿スプレッドシートの月次バックアップ（Google Apps Script）
 *
 * 家計簿スプレッドシートの「拡張機能 > Apps Script」に貼り付けて使う。
 * スプレッドシートに紐づいたスクリプトなので、ID の直書きは不要。
 *
 * - backupSpreadsheet(): スプレッドシート全体を Drive のバックアップフォルダにコピーし、
 *   KEEP_COUNT 件を超えた古いコピーをゴミ箱へ移す（ゴミ箱から 30 日間は復元可能）。
 * - setupMonthlyTrigger(): 毎月 1 日 3 時台に backupSpreadsheet を実行するトリガーを登録する。
 *   何度実行しても重複登録しない。
 *
 * このファイルはアプリ本体とは無関係（GitHub Pages には配信しない）。設置手順は Readme.md を参照。
 */

const BACKUP_FOLDER_NAME = '家計簿バックアップ';
const BACKUP_PREFIX = '家計簿_backup_';
const KEEP_COUNT = 12; // 残す世代数（月次なら 1 年分）

function backupSpreadsheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const folder = getOrCreateFolder_(BACKUP_FOLDER_NAME);
  const stamp = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd_HHmm');
  const copy = DriveApp.getFileById(ss.getId()).makeCopy(BACKUP_PREFIX + stamp, folder);
  console.log('バックアップ作成: ' + copy.getName() + ' (' + copy.getUrl() + ')');
  pruneOldBackups_(folder);
}

function setupMonthlyTrigger() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'backupSpreadsheet')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('backupSpreadsheet')
    .timeBased()
    .onMonthDay(1)
    .atHour(3)
    .inTimezone('Asia/Tokyo')
    .create();
  console.log('トリガー登録: 毎月 1 日 3 時台に backupSpreadsheet を実行');
}

function getOrCreateFolder_(name) {
  const it = DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : DriveApp.createFolder(name);
}

function pruneOldBackups_(folder) {
  const files = [];
  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (f.getName().startsWith(BACKUP_PREFIX)) files.push(f);
  }
  files.sort((a, b) => b.getDateCreated() - a.getDateCreated()); // 新しい順
  files.slice(KEEP_COUNT).forEach(f => {
    f.setTrashed(true);
    console.log('古いバックアップをゴミ箱へ: ' + f.getName());
  });
}
