// store.js
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

let _dataPath = null;
let _db = null;

const DEFAULT_SETTINGS = {
  id: 'settings',
  etablissment: {
    nom: 'Le 103 — Hôtel & Marina',
    adresse: '123 Rue du Port, Ville, QC',
    telephone: '(555) 555-5555',
    courriel: 'info@exemple.com'
  },
  devise: 'CAD',
  taxes: {
    TPS: 5.0,
    TVQ: 9.975
  },
  prochainNumeroFacture: 1
};

function generateRooms() {
  // 24 chambres: 101-124 avec types/rates par défaut
  const types = ['Simple', 'Double', 'Suite'];
  const rates = { 'Simple': 120, 'Double': 150, 'Suite': 220 };
  const rooms = [];
  for (let n = 101; n <= 124; n++) {
    const type = types[(n - 101) % types.length];
    rooms.push({
      id: randomUUID(),
      number: String(n),
      type,
      rate: rates[type],
      status: 'Disponible'
    });
  }
  return rooms;
}

function generateSlips() {
  // 70 quais: Q01 - Q70
  const slips = [];
  for (let i = 1; i <= 70; i++) {
    const code = 'Q' + String(i).padStart(2, '0');
    const length = 25 + (i % 6) * 5; // 25,30,35,40,45,50
    const rate = 2.5 * length; // tarif/jour approximatif
    slips.push({
      id: randomUUID(),
      code,
      length,
      rate,
      status: 'Disponible'
    });
  }
  return slips;
}

function loadOrInit() {
  if (!fs.existsSync(_dataPath)) {
    _db = {
      settings: [DEFAULT_SETTINGS],
      rooms: generateRooms(),
      slips: generateSlips(),
      clients: [],
      reservations: [],
      invoices: []
    };
    fs.writeFileSync(_dataPath, JSON.stringify(_db, null, 2), 'utf-8');
  } else {
    _db = JSON.parse(fs.readFileSync(_dataPath, 'utf-8'));
  }
}

function save() {
  fs.writeFileSync(_dataPath, JSON.stringify(_db, null, 2), 'utf-8');
}

function findIndexById(arr, id) {
  return arr.findIndex(x => x.id === id);
}

const Store = {
  init(app) {
    const userData = app.getPath('userData');
    _dataPath = path.join(userData, 'data.json');
    loadOrInit();
  },
  _getRaw() {
    return _db;
  },
  getAll(collection) {
    if (!_db[collection]) return [];
    return _db[collection];
  },
  insert(collection, item) {
    if (!_db[collection]) _db[collection] = [];
    if (!item.id) item.id = randomUUID();
    item.createdAt = item.createdAt || new Date().toISOString();
    _db[collection].push(item);
    if (collection === 'invoices') {
      // nothing
    }
    save();
    return item;
  },
  update(collection, id, updates) {
    if (!_db[collection]) return null;
    const i = findIndexById(_db[collection], id);
    if (i === -1) return null;
    _db[collection][i] = { ..._db[collection][i], ...updates, updatedAt: new Date().toISOString() };
    save();
    return _db[collection][i];
  },
  remove(collection, id) {
    if (!_db[collection]) return false;
    const i = findIndexById(_db[collection], id);
    if (i === -1) return false;
    _db[collection].splice(i, 1);
    save();
    return true;
  },
  reset() {
    _db = {
      settings: [DEFAULT_SETTINGS],
      rooms: generateRooms(),
      slips: generateSlips(),
      clients: [],
      reservations: [],
      invoices: []
    };
    save();
    return true;
  }
};

module.exports = Store;
