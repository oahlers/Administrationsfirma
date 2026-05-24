/**
 * supabase-db.js
 * Thin Supabase REST adapter – eksponerer præcis samme interface som det
 * lokale window.db, så resten af app.js ikke behøver ændres.
 *
 * Bruger Supabase Service Role Key (server-side nøgle) fra lokal config –
 * dette er sikkert i en Electron desktop-app da koden kører lokalt.
 *
 * Aktiveres ved at kalde: SupabaseDb.init(url, serviceKey)
 */

class SupabaseDb {
  constructor(url, serviceKey) {
    this.url = url.replace(/\/$/, ''); // fjern trailing slash
    this.key = serviceKey;
    this.bucket = 'dokumenter';
  }

  // ── Interne helpers ─────────────────────────────────────────────────────────

  _headers(extra = {}) {
    return {
      'apikey': this.key,
      'Authorization': `Bearer ${this.key}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation',
      ...extra,
    };
  }

  async _request(path, method = 'GET', body = null, extraHeaders = {}) {
    const opts = {
      method,
      headers: this._headers(extraHeaders),
    };
    if (body !== null) opts.body = JSON.stringify(body);

    const res = await fetch(`${this.url}${path}`, opts);

    if (!res.ok) {
      const msg = await res.text();
      throw new Error(`Supabase ${method} ${path} fejlede (${res.status}): ${msg}`);
    }

    const text = await res.text();
    if (!text) return null;
    try { return JSON.parse(text); } catch { return null; }
  }

  // ── Database API (matcher window.db interface) ───────────────────────────────

  async getAll(table) {
    const data = await this._request(`/rest/v1/${table}?select=*&order=created_at.desc`);
    return data || [];
  }

  async add(table, item) {
    // Fjern lokalt genererede IDs – lad Supabase generere UUID
    const { id: _id, createdAt: _ca, ...rest } = item;
    const data = await this._request(`/rest/v1/${table}`, 'POST', rest);
    const row = Array.isArray(data) ? data[0] : data;
    // Normalisér felt-navne til det lokale format (created_at → createdAt)
    return this._normalise(row);
  }

  async update(table, id, updates) {
    const { id: _id, createdAt: _ca, ...rest } = updates;
    const data = await this._request(
      `/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`,
      'PATCH',
      { ...rest, updated_at: new Date().toISOString() }
    );
    const row = Array.isArray(data) ? data[0] : data;
    return this._normalise(row);
  }

  async delete(table, id) {
    await this._request(
      `/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`,
      'DELETE',
      null,
      { 'Prefer': '' } // DELETE behøver ikke return=representation
    );
    return true;
  }

  async getById(table, id) {
    const data = await this._request(
      `/rest/v1/${table}?id=eq.${encodeURIComponent(id)}&select=*`
    );
    const row = Array.isArray(data) ? data[0] : data;
    return row ? this._normalise(row) : null;
  }

  // Eksport (returner rådata)
  async exportData(table) {
    return this.getAll(table);
  }

  // ── Storage API ──────────────────────────────────────────────────────────────

  /**
   * Upload en fil til Supabase Storage.
   * @param {string} storagePath  Sti i bucketen, fx "2024_lejekontrakt.pdf"
   * @param {Uint8Array} fileBytes Filindholdet som bytes
   * @param {string} contentType  MIME-type, fx "application/pdf"
   */
  async storageUpload(storagePath, fileBytes, contentType) {
    const res = await fetch(
      `${this.url}/storage/v1/object/${this.bucket}/${storagePath}`,
      {
        method: 'POST',
        headers: {
          'apikey': this.key,
          'Authorization': `Bearer ${this.key}`,
          'Content-Type': contentType || 'application/octet-stream',
          'Cache-Control': '3600',
          'x-upsert': 'true',
        },
        body: fileBytes,
      }
    );
    if (!res.ok) {
      const msg = await res.text();
      throw new Error(`Storage upload fejlede (${res.status}): ${msg}`);
    }
    return storagePath;
  }

  /**
   * Hent public URL til en fil (virker kun med public bucket).
   */
  storagePublicUrl(storagePath) {
    return `${this.url}/storage/v1/object/public/${this.bucket}/${storagePath}`;
  }

  /**
   * Slet en fil fra Supabase Storage.
   */
  async storageDelete(storagePath) {
    const res = await fetch(
      `${this.url}/storage/v1/object/${this.bucket}`,
      {
        method: 'DELETE',
        headers: {
          'apikey': this.key,
          'Authorization': `Bearer ${this.key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ prefixes: [storagePath] }),
      }
    );
    if (!res.ok) throw new Error(`Storage delete fejlede (${res.status})`);
    return true;
  }

  // ── Intern normalisering ─────────────────────────────────────────────────────

  /**
   * Supabase returnerer snake_case felter og timestamptz.
   * Vi mapper de vigtigste felter til camelCase så eksisterende kode virker.
   */
  _normalise(row) {
    if (!row) return row;
    return {
      ...row,
      // Normalisér timestamps
      createdAt: row.created_at || row.createdAt,
      updatedAt: row.updated_at || row.updatedAt,
      // Normalisér felt-navne der bruges i UI
      beboerNavn:   row.beboer_navn   ?? row.beboerNavn,
      beboerId:     row.beboer_id     ?? row.beboerId,
      beboerIds:    row.beboer_ids    ?? row.beboerIds,
      forfaldsdato: row.forfaldsdato,
      originalName: row.original_name ?? row.originalName,
      storedName:   row.storage_path  ?? row.storedName,
      uploadetAf:   row.uploadet_af   ?? row.uploadetAf,
    };
  }
}

// ── Singleton og aktivering ───────────────────────────────────────────────────

let _supabaseInstance = null;

/**
 * Aktiver Supabase-adapteren.
 * Kaldes fra app.js ved opstart hvis config er til stede.
 * Overskriver window.db og window.dok med Supabase-implementationer.
 */
function aktiverSupabase(url, serviceKey) {
  _supabaseInstance = new SupabaseDb(url, serviceKey);

  // ── Erstat window.db med Supabase-adapter ──────────────────────────────────
  // Beholder fallback til lokal for exportData
  window.db = {
    getAll:     (t)       => _supabaseInstance.getAll(t),
    add:        (t, item) => _supabaseInstance.add(t, item),
    update:     (t, id, u)=> _supabaseInstance.update(t, id, u),
    delete:     (t, id)   => _supabaseInstance.delete(t, id),
    getById:    (t, id)   => _supabaseInstance.getById(t, id),
    exportData: (t)       => _supabaseInstance.exportData(t),
  };

  // ── Erstat window.dok med Supabase Storage ─────────────────────────────────
  window.dok = {
    upload: async () => {
      // Åbn fildialog via Electron IPC (returnerer { filePaths, fileBytes[] })
      const files = await window.fileUtils.pickAndRead();
      if (!files || !files.length) return [];
      const results = [];
      for (const f of files) {
        const bytes = new Uint8Array(f.bytes);
        const ext = f.ext.replace('.', '');
        const mime = mimeType(ext);
        const safeName = `${Date.now()}_${f.originalName.replace(/[^a-zA-Z0-9æøåÆØÅ._-]/g, '_')}`;
        await _supabaseInstance.storageUpload(safeName, bytes, mime);
        results.push({
          originalName: f.originalName,
          storedName: safeName,
          ext: f.ext,
          size: f.size,
        });
      }
      return results;
    },
    open: async (storedName) => {
      // Åbn filen via Supabase public URL i systemets browser/program
      const url = _supabaseInstance.storagePublicUrl(storedName);
      window.open(url, '_blank');
      return true;
    },
    deleteFile: async (storedName) => {
      await _supabaseInstance.storageDelete(storedName);
      return true;
    },
    publicUrl: (storedName) => _supabaseInstance.storagePublicUrl(storedName),
  };

  console.info('[Supabase] Adapter aktiveret –', url);
  return _supabaseInstance;
}

function mimeType(ext) {
  const map = {
    pdf: 'application/pdf',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    doc: 'application/msword',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    xls: 'application/vnd.ms-excel',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    txt: 'text/plain',
  };
  return map[ext] || 'application/octet-stream';
}

function erSupabaseAktiveret() {
  return _supabaseInstance !== null;
}
