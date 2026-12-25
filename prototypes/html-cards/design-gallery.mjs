/** A visual review surface for authored references and model-generated cards. */
export function renderDesignGallery(rows) {
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const authored = rows.every((r) => r.source === 'authored-reference');
  const available = rows.filter((r) => r.htmlFile);
  const labels = {
    playful: ['一点小调皮', '把道歉，做成一份小小的和好礼物。'],
    'bold-poster': ['为你大声庆祝', '有蛋糕，有愿望，还有藏起来的偏爱。'],
    'retro-zine': ['把回忆留在手边', '一首老歌，就能回到只有你们懂的时刻。'],
    vellum: ['温柔，慢一点', '喜欢的不只是你，还有一起度过的日常。'],
    grove: ['让心意慢慢开花', '那些不起眼的照顾，最后长成了整个世界。'],
    'pink-script': ['只写给你', '按住信封，打开一句很轻、很确定的喜欢。'],
  };
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>一些想送给你的心情 · MewtruCard</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f2ea;color:#263c32;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;-webkit-font-smoothing:antialiased}header,main,footer{max-width:1180px;margin:auto;padding-left:36px;padding-right:36px}.masthead{display:flex;justify-content:space-between;align-items:center;padding:28px 0;border-bottom:1px solid #263c3230;font-size:12px;letter-spacing:.1em}.brand{font:bold 19px Georgia,serif;letter-spacing:-.03em}.intro{padding:58px 0 48px;display:flex;gap:36px;align-items:end;justify-content:space-between}h1{font:500 clamp(32px,4.7vw,58px)/1.2 Georgia,'Songti SC',serif;letter-spacing:-.035em;margin:0}h1 em{font-style:normal;color:#a34f3f}.intro p{font-size:14px;line-height:1.9;max-width:28em;margin:0;color:#647065}.collection{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:48px 32px}.card-study{min-width:0}.caption-top{display:flex;justify-content:space-between;gap:12px;font-size:11px;color:#687569;padding:0 0 13px;letter-spacing:.08em}.stage{position:relative;width:100%;aspect-ratio:9/16;background:#e3dfd3;overflow:hidden;box-shadow:0 8px 15px #25352a0b}.stage img{display:block;width:100%;height:100%;object-fit:cover}.stage iframe{position:absolute;inset:0;width:360px;height:640px;border:0;transform-origin:top left}.caption{padding-top:20px}h2{font-size:17px;letter-spacing:.015em;font-weight:500;margin:0 0 8px}.caption p{font-size:12px;line-height:1.7;color:#677167;margin:0 0 16px;min-height:40px}.actions{display:flex;align-items:center;justify-content:space-between;gap:10px}button,a{font:inherit}button{border:1px solid #263c3260;border-radius:2px;background:transparent;color:#263c32;padding:9px 15px;font-size:12px;cursor:pointer;transition:background .2s,color .2s}button:hover{background:#263c32;color:#f5f2ea}button:focus-visible,a:focus-visible{outline:2px solid #a34f3f;outline-offset:4px}a{font-size:12px;color:#526357;text-underline-offset:4px}footer{padding-top:64px;padding-bottom:34px;font-size:12px;color:#687569;display:flex;justify-content:space-between;gap:24px;line-height:1.8}footer p{margin:0;max-width:60em}.card-study{animation:enter .7s both}.card-study:nth-child(2){animation-delay:.08s}.card-study:nth-child(3){animation-delay:.16s}@keyframes enter{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}@media(max-width:900px){.collection{grid-template-columns:repeat(2,minmax(0,1fr))}.intro{display:block}.intro p{margin-top:24px}}@media(max-width:570px){header,main,footer{padding-left:24px;padding-right:24px}.masthead{padding:22px 0}.intro{padding:36px 0}.collection{grid-template-columns:minmax(0,360px);justify-content:center;gap:42px}footer{flex-direction:column}.caption p{min-height:0}}@media(prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important;transition:none!important}}
</style></head><body><header><div class="masthead"><span class="brand">MewtruCard.</span><span>${authored ? '设计样卡' : '模型生成预览'} / ${String(available.length).padStart(2, '0')} 种心情</span></div><div class="intro"><h1>小小一张卡，<br><em>满满都是你。</em></h1><p>把祝福做成一件值得留下的小礼物。<br>打开卡片，轻触、长按，发现藏在里面的心意。</p></div></header><main class="collection">
${available.map((r, i) => {
    const [title, detail] = labels[r.artDirection?.reference] || [r.label, '送给一个特别的人。'];
    return `<article class="card-study"><div class="caption-top"><span>${String(i + 1).padStart(2, '0')} / ${esc(r.artDirection?.reference)}</span><span>${esc(r.acts?.includes('hold') ? '长按，拆开小心意' : '轻触，收下小惊喜')}</span></div><div class="stage" data-card="${esc(r.htmlFile)}"><img src="posters/${esc(r.id)}-9x16.png" alt="${esc(title)}卡片的完整静态预览"></div><div class="caption"><h2>${esc(title)}</h2><p>${esc(detail)}</p><div class="actions"><button type="button" data-play aria-label="打开${esc(title)}卡片">打开这张卡 ↗</button><a href="${esc(r.htmlFile)}" target="_blank" rel="noopener">全屏查看</a></div></div></article>`;
  }).join('')}
</main><footer><p>${authored ? '这六张是人工设计的 HTML 参考样卡，已作为对应风格的构图示例接入生成提示词。' : '这些卡片由模型生成，采用参考风格提示词与现有卡片运行时。'}<br>风格来源：beautiful-html-templates。卡片文案与插画为场景化演绎。</p><a href="index.html">查看排版与互动检查</a></footer>
<script>
const resize = new ResizeObserver(entries => { for (const { target } of entries) { const frame = target.querySelector('iframe'); if (frame) frame.style.transform = 'scale(' + target.clientWidth / 360 + ')'; } });
document.querySelectorAll('.stage').forEach(stage => resize.observe(stage));
document.querySelectorAll('[data-play]').forEach(button => button.addEventListener('click', () => {
  const study = button.closest('.card-study'); const stage = study.querySelector('.stage');
  document.querySelectorAll('.stage iframe').forEach(frame => frame.remove());
  document.querySelectorAll('[data-play]').forEach(other => { other.textContent = '打开这张卡 ↗'; });
  const frame = document.createElement('iframe'); frame.setAttribute('sandbox','allow-scripts'); frame.title = study.querySelector('h2').textContent; frame.src = stage.dataset.card; frame.style.transform = 'scale(' + stage.clientWidth / 360 + ')'; stage.append(frame); button.textContent = '再感受一次 ↻';
}));
</script></body></html>`;
}
