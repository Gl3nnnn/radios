const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbFile = path.join(__dirname, 'simulator.db');

const db = new sqlite3.Database(dbFile, err => {
  if (err) {
    console.error('SQLite load error:', err);
    process.exit(1);
  }
});

const init = () => {
  db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp INTEGER,
      type TEXT,
      station TEXT,
      target TEXT,
      details TEXT
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS recordings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp INTEGER,
      name TEXT,
      type TEXT,
      filename TEXT
    )`);
  });
};

const insertHistory = (entry) => {
  const stmt = db.prepare(`INSERT INTO history (timestamp, type, station, target, details) VALUES (?, ?, ?, ?, ?)`);
  stmt.run(Date.now(), entry.type, entry.station || '', entry.target || '', entry.details || '');
  stmt.finalize();
};

const getHistory = (callback) => {
  db.all(`SELECT * FROM history ORDER BY timestamp DESC LIMIT 500`, [], callback);
};

const saveRecording = (meta, callback) => {
  const stmt = db.prepare(`INSERT INTO recordings (timestamp, name, type, filename) VALUES (?, ?, ?, ?)`);
  stmt.run(Date.now(), meta.name, meta.type, meta.filename, function (err) {
    if (callback) callback(err, { id: this.lastID });
  });
  stmt.finalize();
};

const getRecordingById = (id, callback) => {
  db.get(`SELECT * FROM recordings WHERE id = ?`, [id], callback);
};

const deleteRecording = (id, callback) => {
  db.run(`DELETE FROM recordings WHERE id = ?`, [id], callback);
};

const getRecordings = (callback) => {
  db.all(`SELECT * FROM recordings ORDER BY timestamp DESC LIMIT 100`, [], callback);
};

module.exports = {
  init,
  insertHistory,
  getHistory,
  saveRecording,
  getRecordingById,
  deleteRecording,
  getRecordings,
};
