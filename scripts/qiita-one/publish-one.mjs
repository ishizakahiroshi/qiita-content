// Publish one reviewed article to Qiita and keep a durable receipt on qiita-one/<article_key>.
// Run by .github/workflows/publish-one.yml. Per-article differences live in articles.json next to this file.
//
// Environment: ARTICLE_KEY, SOURCE_SHA, REVIEWED_SHA, EXISTING_ITEM_ID, QIITA_TOKEN, DIAGNOSE_ONLY,
// INCLUDE_SUMMARY, RUNNER_TEMP (the fixed qiita-cli install lives in $RUNNER_TEMP/qiita-one-cli),
// GITHUB_RUN_ID. The current directory must be the checkout of the qiita-one/<article_key> branch.
//
// Per-article switches in articles.json (articles published before a switch existed keep it off,
// so a re-run reads and writes their existing receipts exactly as before):
// - strict_receipt: record basename in the receipt, require it to match, and refuse a receipt without its article
// - enumerate_existing_marker: before a first publication, refuse if any existing item already carries the marker
// - require_string_id_and_updated_at: require string `id` and `updated_at` in the manuscript frontmatter
// - classify_cli_failure: record a coarse error class in the receipt when the CLI fails
// - images.name_pattern: file name rule with (number)(role) groups; images.sha256: exact reviewed assets
// - images.size: exact PNG width and height; manuscript_sha256: exact reviewed manuscript; summary: optional link
import fs from 'node:fs';
import path from 'node:path';
import cp from 'node:child_process';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const articles = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'articles.json'), 'utf8'));
const key = process.env.ARTICLE_KEY || '';
if (!Object.hasOwn(articles, key)) {
  console.error('::error::Unknown article key');
  process.exit(1);
}
const config = articles[key];
const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const imageCount = config.images.count;
const countWord = words[imageCount];
const CountWord = countWord[0].toUpperCase() + countWord.slice(1);
const namePattern = config.images.name_pattern ? new RegExp(config.images.name_pattern) : null;
const expectedAssets = config.images.sha256 || null;

const tools = path.join(process.env.RUNNER_TEMP, 'qiita-one-cli');
const matter = createRequire(import.meta.url)(path.join(tools, 'node_modules/gray-matter'));
const basename = config.basename;
const account = 'ishizakahiroshi';
const source = process.env.SOURCE_SHA;
const sourceBase = `https://raw.githubusercontent.com/${config.source_repo}/${source}/${config.source_dir}/`;
const marker = `<!-- dots-article:${key} -->`;
const root = path.join(process.env.RUNNER_TEMP, 'qiita-one-root');
const out = path.join('publication', key);
const receiptPath = path.join(out, 'publication.json');
const targetPath = path.join(out, `${basename}.md`);
const run = (args) => cp.execFileSync('git', args, {stdio: 'pipe'});
const stop = (reason) => { const error = new Error(reason); error.safeDiagnostic = true; throw error; };
fs.mkdirSync(out, {recursive: true});
if (config.strict_receipt && fs.existsSync(receiptPath) && !fs.existsSync(targetPath)) stop('Publication receipt exists without its target article');
fs.mkdirSync(path.join(root, 'public'), {recursive: true});
fs.writeFileSync(path.join(root, 'qiita.config.json'), JSON.stringify({includePrivate:false}));
const textFetch = async (url) => {
  const r = await fetch(url);
  if (!r.ok) stop(`Public source unavailable: HTTP ${r.status}`);
  return r.text();
};
const api = async (route) => {
  const r = await fetch(`https://qiita.com/api/v2/${route}`, {
    headers: {Authorization: `Bearer ${process.env.QIITA_TOKEN}`}
  });
  if (!r.ok) stop(`Qiita read failed: HTTP ${r.status}`);
  return r.json();
};
const checkItem = (item) => {
  if (item.user?.id !== account || !item.body?.includes(marker)) stop('Item account or stable article marker mismatch');
  if (item.private !== false) stop('Item is not public');
};
const classifyCliFailure = (result) => {
  const output = String(result.stderr || '') + '\n' + String(result.stdout || '');
  if (/QiitaRateLimitError/u.test(output)) {
    return /一定期間内.{0,30}投稿|投稿数.{0,30}上限|投稿.{0,20}(?:回数|頻度).{0,20}(?:上限|制限)|article(?:s)? creation limit|posting limit/iu.test(output)
      ? 'qiita-posting-limit-confirmed' : 'qiita-rate-limit-unspecified';
  }
  if (/QiitaUnauthorizedError/u.test(output)) return 'qiita-unauthorized';
  if (/QiitaForbiddenError|QiitaForbiddenOrBadRequestError/u.test(output)) return 'qiita-forbidden-or-bad-request';
  if (/QiitaBadRequestError|QiitaUnprocessableEntityError/u.test(output)) return 'qiita-input-rejected';
  if (/QiitaFetchError/u.test(output)) return 'qiita-network-failure';
  if (/QiitaInternalServerError/u.test(output)) return 'qiita-server-failure';
  return 'unknown';
};
const persist = (receipt) => {
  fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + '\n');
  run(['add', '--', receiptPath, targetPath]);
  const diff = cp.spawnSync('git', ['diff', '--cached', '--quiet']);
  if (diff.error || ![0, 1].includes(diff.status)) stop('Cannot inspect staged publication receipt');
  if (diff.status === 1) {
    run(['commit', '-m', `Record single article ${receipt.state}`]);
    run(['push', 'origin', `HEAD:refs/heads/qiita-one/${key}`]);
  }
};
(async () => {
  if (process.env.INCLUDE_SUMMARY === 'true' && !config.summary) stop('This article has no summary link to include');
  if (!/^[0-9a-f]{40}$/.test(source) || source !== process.env.REVIEWED_SHA) stop('Source/review SHA mismatch');
  if (!process.env.QIITA_TOKEN) stop('QIITA_TOKEN is absent');
  const user = await api('authenticated_user');
  if (user.id !== account) stop('Authenticated Qiita account mismatch');
  console.log('Qiita account verified');
  const prior = fs.existsSync(receiptPath) ? JSON.parse(fs.readFileSync(receiptPath, 'utf8')) : null;
  if (prior && (prior.article_key !== key || prior.account !== account || (config.strict_receipt && prior.basename !== basename))) stop('Receipt identity mismatch');
  let id = prior?.item_id || '';
  let remoteItem = null;
  const suppliedId = process.env.EXISTING_ITEM_ID || '';
  if (suppliedId) {
    if (!/^[0-9a-f]{20}$/.test(suppliedId)) stop('Invalid recovery item ID');
    if (id && id !== suppliedId) stop('Recovery ID differs from receipt');
    const existing = await api(`items/${suppliedId}`);
    checkItem(existing);
    remoteItem = existing;
    id = suppliedId;
  }
  if (prior && ['unknown', 'publishing'].includes(prior.state) && !id) {
    stop('Previous publication outcome is unknown. Verify existing Qiita item, then supply its ID; no new POST allowed.');
  }
  if (config.enumerate_existing_marker && !id) {
    let exhausted = false;
    for (let page = 1; page <= 10; page++) {
      const items = await api(`authenticated_user/items?page=${page}&per_page=100`);
      if (!Array.isArray(items)) stop('Cannot enumerate existing articles');
      if (items.some(item => item.body?.includes(marker))) stop('Existing stable article marker found; reconcile its ID with the receipt before publishing');
      if (items.length < 100) { exhausted = true; break; }
    }
    if (!exhausted) stop('Existing article enumeration exceeded the bounded limit; no new publication allowed');
  }
  if (id) {
    remoteItem = remoteItem || await api(`items/${id}`);
    checkItem(remoteItem);
    const knownHashes = [prior?.confirmed_body_sha256, prior?.pending_body_sha256].filter(Boolean);
    const remoteHash = crypto.createHash('sha256').update(remoteItem.body).digest('hex');
    if (!knownHashes.length || !knownHashes.includes(remoteHash)) stop('Existing article body is not the confirmed or pending body; reconcile remote edits before updating');
  }
  const raw = await textFetch(sourceBase + config.manuscript);
  if (!raw.startsWith('---\n') && !raw.startsWith('---\r\n')) stop('Draft requires Qiita YAML frontmatter');
  if (config.manuscript_sha256 && crypto.createHash('sha256').update(raw).digest('hex') !== config.manuscript_sha256) stop('Source manuscript hash differs from reviewed text');
  const article = matter(raw);
  const d = article.data;
  if (typeof d.title !== 'string' || !d.title.trim()) stop('Missing title');
  if (!Array.isArray(d.tags) || d.tags.length < 1 || d.tags.length > 5 || d.tags.some(t => typeof t !== 'string' || !t.trim())) stop('Invalid tags');
  if (d.private !== false || d.ignorePublish !== false || d.slide !== false) stop('Publication frontmatter mismatch');
  if (config.require_string_id_and_updated_at && (typeof d.updated_at !== 'string' || typeof d.id !== 'string')) stop('Qiita updated_at and id must be strings');
  if (d.organization_url_name !== '') stop('Organization assignment is outside this task');
  if (d.id && d.id !== id) stop('Source item ID not consistent with durable receipt');
  if (/[—―]/u.test(article.content) || /(?:(?<![A-Za-z0-9+.-])[A-Za-z]:[\\/]|\/Users\/|\/home\/[^\s/]+\/)/u.test(article.content)) stop('Draft contains banned dash or local absolute path');
  if (/TODO|PLACEHOLDER|公開後に.*差し替え/u.test(article.content)) stop('Draft contains unfinished placeholders');
  if (/<img\b/i.test(article.content)) stop('HTML images are outside the reviewed inline PNG route');
  const references = [...article.content.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)];
  if (references.length !== imageCount) stop(`Exactly ${countWord} inline PNG image references are required`);
  const imageUrls = [];
  const roles = new Set();
  const numbers = new Set();
  let body = article.content;
  for (const match of references) {
    const name = match[1].replace(/^\.\//, '');
    if (namePattern) {
      const asset = namePattern.exec(name);
      if (!asset) stop(config.images.name_pattern_message);
      numbers.add(asset[1]);
      roles.add(asset[2]);
    }
    if (expectedAssets && !Object.hasOwn(expectedAssets, name)) stop(`Image is outside the ${countWord} reviewed final PNG assets`);
    const url = sourceBase + name;
    const r = await fetch(url);
    if (!r.ok) stop(`Image unavailable: HTTP ${r.status}`);
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.length < 24 || bytes.subarray(0,8).toString('hex') !== '89504e470d0a1a0a') stop('Invalid PNG image');
    if (config.images.size) {
      const [width, height] = config.images.size;
      if (bytes.readUInt32BE(16) !== width || bytes.readUInt32BE(20) !== height) stop(`PNG dimensions must match the reviewed ${width}x${height} assets`);
    } else if (!bytes.readUInt32BE(16) || !bytes.readUInt32BE(20)) stop('Invalid PNG dimensions');
    if (expectedAssets && crypto.createHash('sha256').update(bytes).digest('hex') !== expectedAssets[name]) stop('Final PNG hash differs from the locally reviewed asset');
    imageUrls.push(url);
    body = body.replace(match[0], match[0].replace(match[1], url));
  }
  if (new Set(imageUrls).size !== imageCount || (namePattern && (roles.size !== imageCount || numbers.size !== imageCount))) stop(`${CountWord} distinct final image roles and numbers are required`);
  if (config.summary && process.env.INCLUDE_SUMMARY === 'true') {
    if (!id) stop('Summary link update requires the existing verified item ID');
    const summaryUrl = config.summary.url;
    const summary = await textFetch(summaryUrl);
    if (!summary.includes(d.title) || !summary.includes(`https://qiita.com/${account}/items/${id}`)) stop('Summary page title or published item link differs');
    const anchorIndex = config.summary.anchor_reference;
    const anchor = references[anchorIndex][0].replace(references[anchorIndex][1], imageUrls[anchorIndex]);
    if (!body.includes(anchor)) stop('Summary placement anchor is missing');
    const guide = `- 少し忙しい人向け：[5分で読める要約版（個人サイト）](${summaryUrl})\n- もっと深掘りしたい人は、このまま本文へどうぞ。`;
    body = body.replace(anchor, `${anchor}\n\n${guide}`);
  }
  body = body.replaceAll(marker, '').trimEnd() + '\n\n' + marker + '\n';
  const data = {title:d.title, tags:d.tags, private:false, updated_at:remoteItem?.updated_at || '', id:id || '', organization_url_name:'', slide:false, ignorePublish:false};
  const prepared = matter.stringify(body, data);
  const localMd = path.join(root, 'public', `${basename}.md`);
  fs.writeFileSync(localMd, prepared);
  fs.writeFileSync(targetPath, prepared);
  const receipt = {article_key:key, account, state:'unknown', item_id:id || null, source_repo:config.source_repo, source_sha:source};
  if (config.strict_receipt) receipt.basename = basename;
  Object.assign(receipt, {
    reviewed_sha:process.env.REVIEWED_SHA, run_id:process.env.GITHUB_RUN_ID,
    confirmed_body_sha256:remoteItem ? crypto.createHash('sha256').update(remoteItem.body).digest('hex') : null,
    pending_body_sha256:crypto.createHash('sha256').update(body).digest('hex'), image_urls:imageUrls
  });
  // Durable uncertainty is written BEFORE any external publication. A cancelled runner cannot safely create again.
  if (process.env.DIAGNOSE_ONLY === 'true') {
    console.log(`Account, reviewed article and all ${countWord} PNG assets validated; publication not invoked`);
    return;
  }
  persist(receipt);
  const cli = path.join(tools, 'node_modules/@qiita/qiita-cli/dist/main.js');
  if (!fs.existsSync(cli)) stop('Fixed CLI entrypoint is missing; receipt remains unknown');
  const result = cp.spawnSync(process.execPath, [cli, 'publish', basename, '--root', root, '--config', root], {
    env:process.env, encoding:'utf8', timeout:240000
  });
  // Do not print CLI output: it can contain private API error bodies or other synced article names.
  if (result.status !== 0) {
    if (config.classify_cli_failure) {
      receipt.error_class = classifyCliFailure(result);
      persist(receipt);
      stop(`Single article CLI failed (${receipt.error_class}); receipt remains unknown. Reconcile before retry.`);
    }
    stop('Single article CLI failed; receipt remains unknown. Inspect privately and reconcile before retry.');
  }
  const publishedText = fs.readFileSync(localMd, 'utf8');
  const published = matter(publishedText);
  id = published.data.id;
  if (typeof id !== 'string' || !/^[0-9a-f]{20}$/.test(id)) stop('CLI did not write a valid item ID; receipt remains unknown');
  fs.writeFileSync(targetPath, publishedText);
  receipt.item_id = id;
  receipt.confirmed_body_sha256 = receipt.pending_body_sha256;
  receipt.url = `https://qiita.com/${account}/items/${id}`;
  receipt.state = 'published';
  persist(receipt);
  const item = await api(`items/${id}`);
  checkItem(item);
  if (item.title !== d.title || item.body !== body || imageUrls.some(url => !item.body.includes(url))) stop('Published body or image references differ');
  const page = await textFetch(receipt.url);
  if (!page.includes(id)) stop('Public page identity not found');
  receipt.state = 'verified-http';
  receipt.verified_at = new Date().toISOString();
  receipt.visual_acceptance = 'pending-browser';
  persist(receipt);
  console.log(`Published one article: ${receipt.url}; browser visual check still required`);
})().catch(error => {
  const message = error.safeDiagnostic ? error.message : 'Unexpected runner failure; raw details suppressed';
  console.error(`::error::${message}`);
  process.exitCode = 1;
});
