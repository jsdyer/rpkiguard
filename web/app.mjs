import { STATES, asnOf, ipOf, prefixOf, apiURL, unpack, explanation } from './model.mjs?v=ip';

const $ = id => document.getElementById(id);
const form = $('validation');
const asn = form.elements.asn, prefix = form.elements.prefix;
const status = $('status');
let validation, discovery;

function note(message, error = false) {
  status.textContent = message;
  status.dataset.error = String(error);
}

// Results stay in memory. Comparing them never submits a second lookup.
let kept = null, current = null;
function card(container, item) {
  container.replaceChildren();
  if (!item) {
    container.textContent = 'Check another IP or validate a network and prefix to compare.';
    return;
  }
  const verdict = document.createElement('strong');
  verdict.textContent = item.verdict;
  const subject = document.createElement('code');
  subject.textContent = item.subject;
  const detail = document.createElement('small');
  detail.textContent = item.time;
  container.append(subject, verdict, detail);
}
function renderPair() {
  $('saved').hidden = !kept;
  $('compare').hidden = !kept || !current || kept === current;
  $('keep').textContent = kept === current && kept ? 'Kept for comparison' : kept ? 'Replace kept result' : 'Keep for comparison';
  $('keep').disabled = !!kept && kept === current;
  if (kept) {
    card($('prior'), kept);
    card($('latest'), current === kept ? null : current);
  } else {
    $('prior').replaceChildren();
    $('latest').replaceChildren();
  }
}
function clearCurrent() {
  current = null;
  $('result').hidden = true;
  renderPair();
}
function another() {
  const input = $('discovery').elements.ip;
  input.focus();
  input.select();
}
$('another').onclick = another;
$('to-advanced').onclick = () => {
  $('advanced').open = true;
  asn.focus();
  asn.select();
};
$('keep').onclick = () => {
  if (!current) return;
  kept = current;
  renderPair();
  note('Result kept in this tab. Run a second check to compare.');
  $('comparison-title').focus();
};
$('forget').onclick = () => {
  kept = null;
  renderPair();
  if (current) $('keep').focus();
  else another();
};
$('compare').onclick = () => $('comparison-title').focus();

async function query(url, signal) {
  const r = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(14000)]), credentials: 'omit' });
  if (!r.ok) throw new Error('RIPEstat returned HTTP ' + r.status + '. Try again shortly.');
  return r.json();
}

function message(error) {
  if (error.name === 'TimeoutError') return 'RIPEstat did not respond in time. Try again.';
  return error.message || 'The lookup could not finish.';
}

async function validate(observed = null) {
  if (!observed) $('origins').hidden = true;
  validation?.abort();
  discovery?.abort();
  clearCurrent();
  const a = asnOf(asn.value), p = prefixOf(prefix.value);
  if (!a || !p) { note('Enter an ASN and a valid IPv4 or IPv6 prefix including its length.', true); return; }
  asn.value = 'AS' + a;
  prefix.value = p;
  const task = new AbortController();
  validation = task;
  const url = apiURL('rpki-validation', { resource: a, prefix: p });
  history.replaceState(null, '', '#' + new URLSearchParams({ asn: a, prefix: p }));
  note('Checking published route authorizations…');
  status.focus();
  try {
    const source = unpack(await query(url, task.signal), a, p);
    if (task.signal.aborted) return;
    $('result').dataset.state = source.state;
    $('verdict').textContent = STATES[source.state][0];
    $('observation').replaceChildren();
    if (observed) {
      const link=document.createElement('a');
      link.href=observed.url;
      link.textContent='See the observed route';
      $('observation').append('RIPEstat saw AS'+a+' announcing '+p+', the range containing '+observed.ip+'. ',link);
    } else {
      $('observation').textContent='This checks the pair you entered. Whether the network actually announces this route is a separate question.';
    }
    $('meaning').textContent = explanation(source.state,a,p);
    $('subject').textContent = 'AS' + a + ' · ' + p;
    const time = source.time ? new Date(/(?:Z|[+-]\d\d:\d\d)$/.test(source.time) ? source.time : source.time + 'Z') : null;
    $('lookup-time').textContent = 'Validator ' + source.validator + ' · ' + (time && Number.isFinite(time.getTime()) ? time.toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC') : 'retrieved just now');
    const rows = source.roas.map(row => {
      const tr = document.createElement('tr');
      for (const value of [row.prefix, 'AS' + row.origin, '/' + row.max_length, STATES[row.validity]?.[0] ?? row.validity ?? 'Unspecified']) {
        const td = document.createElement('td');
        td.dataset.label = ['Published range', 'Allowed network', 'Largest slash number', 'Match'][tr.cells.length];
        td.textContent = value;
        tr.append(td);
      }
      return tr;
    });
    $('roas').replaceChildren(...rows);
    $('no-roas').hidden = !!rows.length;
    $('roa-data').hidden = !rows.length;
    $('raw').href = url;
    $('history').href = 'https://coolcode.ca/routearchaeologist/#' + new URLSearchParams({ q: p });
    current = { subject: $('subject').textContent, verdict: $('verdict').textContent, time: $('lookup-time').textContent };
    renderPair();
    $('result').hidden = false;
    note('Lookup complete. The copy link saves the network and range for a fresh permission check.');
    $('result').focus();
  } catch (error) {
    if (!task.signal.aborted) note(message(error), true);
  }
}

form.addEventListener('submit', event => { event.preventDefault(); validate(); });
document.querySelectorAll('[data-asn]').forEach(button => button.addEventListener('click', () => {
  asn.value = button.dataset.asn;
  prefix.value = button.dataset.prefix;
  validate();
}));
document.querySelectorAll('[data-ip]').forEach(button=>button.addEventListener('click',()=>{
  $('discovery').elements.ip.value=button.dataset.ip;
  $('discovery').requestSubmit();
}));
$('discovery').addEventListener('submit', async event => {
  event.preventDefault();
  discovery?.abort();
  validation?.abort();
  $('origins').hidden = true;
  clearCurrent();
  const ip = ipOf(event.currentTarget.elements.ip.value);
  if (!ip) { note('Enter one complete IP address without a prefix length.', true); return; }
  const task = new AbortController();
  discovery = task;
  history.replaceState(null,'','#'+new URLSearchParams({ip}));
  note('Finding the network and address range…');
  status.focus();
  try {
    const url=apiURL('network-info', { resource: ip });
    const response = await query(url, task.signal);
    if (task.signal.aborted) return;
    const p = prefixOf(response?.data?.prefix);
    const choices = [...new Set((Array.isArray(response?.data?.asns) ? response.data.asns : []).map(asnOf).filter(Boolean))];
    if (!p || !choices.length) { note('RIPEstat returned no observed origin for this address. A known ASN and prefix can still be validated.'); return; }
    const check=a=>{asn.value=a;prefix.value=p;return validate({ip,url});};
    if(choices.length===1){await check(choices[0]);return;}
    const buttons = choices.map(a => {
      const button = document.createElement('button');
      button.textContent = 'Validate AS' + a + ' · ' + p;
      button.addEventListener('click', () => check(a));
      return button;
    });
    $('origins').replaceChildren(...buttons);
    $('origins').hidden = false;
    buttons[0].focus();
    note('Choose a network above. Found ' + choices.length + ' observed origin' + (choices.length === 1 ? '' : 's') + ' for ' + p + '.');
  } catch (error) {
    if (!task.signal.aborted) note(message(error), true);
  }
});
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(location.href); note('Lookup link copied.'); }
  catch { note('Copy the lookup URL from the address bar.'); }
});
const params = new URLSearchParams(location.hash.slice(1));
if (params.has('asn') && params.has('prefix')) {
  $('advanced').open=true;
  asn.value = params.get('asn');
  prefix.value = params.get('prefix');
  note('Shared lookup ready. Select Validate to query RIPEstat.');
} else if(params.has('ip')) {
  $('discovery').elements.ip.value=params.get('ip');
  note('Shared address ready. Select Check route to query RIPEstat.');
}
