// Busca (o crea la primera vez) la base de datos D1 y el KV en Cloudflare y pone sus identificadores en wrangler.toml.
// Se ejecuta en el despliegue automático de GitHub; no imprime datos personales.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const w = cmd => execSync('npx wrangler ' + cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const jsonDe = txt => { const i = txt.indexOf('['); return JSON.parse(txt.slice(i)); };

let dbs = jsonDe(w('d1 list --json'));
let db = dbs.find(d => d.name === 'rueda-datos');
if (!db) { console.log('Creando la base de datos rueda-datos…'); w('d1 create rueda-datos'); db = jsonDe(w('d1 list --json')).find(d => d.name === 'rueda-datos'); }
if (!db) throw new Error('No se pudo crear la base de datos');

const buscaKv = () => jsonDe(w('kv namespace list')).find(k => /oauth/i.test(k.title) && /rueda/i.test(k.title));
let kv = buscaKv();
if (!kv) { console.log('Creando el almacén de accesos…'); w('kv namespace create rueda-datos-oauth'); kv = buscaKv(); }
if (!kv) throw new Error('No se pudo crear el KV');

let t = readFileSync('wrangler.toml', 'utf8');
t = t.replace(/database_id = "[^"]*"/, `database_id = "${db.uuid || db.id}"`).replace(/(\[\[kv_namespaces\]\][^[]*?id = )"[^"]*"/, `$1"${kv.id}"`);
writeFileSync('wrangler.toml', t);
console.log('Base de datos y KV listos.');
