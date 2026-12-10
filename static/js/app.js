/* ============================================================
   前端交互脚本
   采用原生 JavaScript，避免引入第三方依赖，便于内网离线部署。
   提供：异步请求封装、筛选表单自动提交、模型执行、图表绘制与提示。
   ============================================================ */

(function () {
  "use strict";

  /** 异步请求封装，自动携带表单数据并处理统一响应结构 */
  async function request(url, options) {
    const opts = Object.assign({ method: "POST", credentials: "same-origin" }, options || {});
    const res = await fetch(url, opts);
    let payload = null;
    try {
      payload = await res.json();
    } catch (e) {
      payload = { ok: false, message: "服务返回格式异常" };
    }
    if (!res.ok && payload && !payload.message) {
      payload.message = "请求失败（HTTP " + res.status + "）";
    }
    return payload;
  }

  /** 表单数据转 FormData */
  function formData(form) {
    return new FormData(form);
  }

  /** 轻量提示条 */
  function toast(message, type) {
    const el = document.createElement("div");
    el.textContent = message;
    el.style.cssText = [
      "position:fixed", "z-index:9999", "right:24px", "bottom:24px",
      "max-width:420px", "padding:11px 16px", "border-radius:6px",
      "font-size:13px", "box-shadow:0 6px 20px rgba(16,24,40,.16)",
      "background:" + (type === "error" ? "#fef2f2" : type === "warn" ? "#fffbeb" : "#ecfdf3"),
      "color:" + (type === "error" ? "#b91c1c" : type === "warn" ? "#92400e" : "#166534"),
      "border:1px solid " + (type === "error" ? "#fecaca" : type === "warn" ? "#fde68a" : "#bbf7d0")
    ].join(";");
    document.body.appendChild(el);
    setTimeout(() => { el.style.opacity = "0"; el.style.transition = "opacity .4s"; }, 2600);
    setTimeout(() => el.remove(), 3100);
  }

  /** 绑定带 data-post 的按钮：异步提交并提示结果 */
  function bindActions() {
    document.querySelectorAll("[data-post]").forEach(function (btn) {
      btn.addEventListener("click", async function (ev) {
        ev.preventDefault();
        const url = btn.getAttribute("data-post");
        const confirmText = btn.getAttribute("data-confirm");
        if (confirmText && !window.confirm(confirmText)) return;
        btn.disabled = true;
        const fd = new FormData();
        const payload = btn.getAttribute("data-payload");
        if (payload) {
          try {
            Object.entries(JSON.parse(payload)).forEach(([k, v]) => fd.append(k, v));
          } catch (e) { /* 忽略解析失败 */ }
        }
        const result = await request(url, { body: fd });
        btn.disabled = false;
        toast(result.message || "已完成", result.ok ? "ok" : "error");
        if (result.ok && btn.getAttribute("data-reload") !== "0") {
          setTimeout(() => window.location.reload(), 620);
        }
      });
    });
  }

  /** 筛选表单：下拉变更即提交 */
  function bindFilters() {
    document.querySelectorAll("form[data-autosubmit] select").forEach(function (sel) {
      sel.addEventListener("change", function () { sel.form.submit(); });
    });
  }

  /** 模型执行：选择范围后调用接口并展示摘要 */
  window.runModel = async function (modelCode) {
    const form = document.getElementById("run-form");
    if (!form) return;
    const fd = formData(form);
    const btn = document.getElementById("run-btn");
    if (btn) { btn.disabled = true; btn.textContent = "执行中……"; }
    const result = await request("/api/models/" + modelCode + "/run", { body: fd });
    if (btn) { btn.disabled = false; btn.textContent = "执行模型"; }
    if (!result.ok) { toast(result.message, "error"); return; }
    const d = result.data || {};
    const box = document.getElementById("run-result");
    if (box) {
      box.style.display = "block";
      box.innerHTML =
        '<div class="notice ok">执行完成：测算 <b>' + d.ent_count + '</b> 户，' +
        '命中 <b>' + d.hit_count + '</b> 户，平均分值 <b>' + d.avg_score + '</b>，' +
        '最高分值 <b>' + d.max_score + '</b>，耗时 <b>' + d.elapsed_ms + '</b> 毫秒。' +
        '批次号 ' + d.run_no + '</div>';
    }
    toast(result.message || "执行完成", "ok");
  };

  /** 试算：单企业代入模型 */
  window.trialModel = async function (modelCode) {
    const form = document.getElementById("trial-form");
    if (!form) return;
    const result = await request("/api/models/" + modelCode + "/trial", { body: formData(form) });
    const box = document.getElementById("trial-result");
    if (!result.ok) { toast(result.message, "error"); return; }
    const d = result.data;
    let html = '<div class="notice ' + (d.hits.length ? "warn" : "ok") + '">' +
      d.ent_name + ' 在 ' + d.period + ' 的测算分值为 <b>' + d.score + '</b>，' +
      '等级 <b>' + lastName(d.level) + '</b>，命中规则 ' + d.hits.length + ' 条。</div>';
    if (d.hits.length) {
      html += '<table class="tbl compact" style="margin-top:10px"><thead><tr>' +
        '<th>规则</th><th>表达式</th><th class="num">分值</th><th>等级</th></tr></thead><tbody>';
      d.hits.forEach(function (h) {
        html += '<tr><td>' + h.rule_name + '</td><td class="mono">' + h.expression +
          '</td><td class="num">' + h.score + '</td><td>' +
          '<span class="badge ' + levelBadge(h.level) + '">' + lastName(h.level) + '</span></td></tr>';
      });
      html += '</tbody></table>';
    }
    html += '<div style="margin-top:10px;font-size:12.5px;color:var(--text-2)">证据链：' +
      d.evidence + '</div>';
    html += '<div style="margin-top:6px;font-size:12.5px;color:var(--text-2)">建议：' +
      d.suggestion + '</div>';
    if (box) { box.style.display = "block"; box.innerHTML = html; }
  };

  /** 规则即时预演 */
  window.previewRule = async function (modelCode) {
    const form = document.getElementById("rule-form");
    if (!form) return;
    const result = await request("/api/models/" + modelCode + "/preview", { body: formData(form) });
    const box = document.getElementById("preview-result");
    if (!box) return;
    if (!result.ok) { box.innerHTML = '<div class="notice danger">' + result.message + '</div>'; return; }
    const d = result.data;
    let html = '<div class="notice ' + (d.ok ? (d.hit ? "warn" : "ok") : "danger") + '">' +
      d.message + (d.ok ? '；代入企业变量后计算结果为 <b>' + d.result + '</b>，判定' +
      (d.hit ? "命中" : "未命中") : "") + '</div>';
    if (d.variables && d.variables.length) {
      html += '<div style="margin-top:8px;font-size:12px;color:var(--text-2)">';
      html += d.variables.map(v => '<span class="chip" style="margin:0 6px 6px 0">' +
        v.var + ' = ' + fmt(v.value) + '</span>').join("");
      html += '</div>';
    }
    box.innerHTML = html;
  };

  /** 公式校验 */
  window.validateFormula = async function () {
    const form = document.getElementById("formula-form");
    const box = document.getElementById("formula-result");
    if (!form || !box) return;
    const fd = new FormData();
    fd.append("formula", form.querySelector("[name=formula]").value);
    const result = await request("/api/indicators/validate", { body: fd });
    if (!result.ok) { box.innerHTML = '<div class="notice danger">' + result.message + '</div>'; return; }
    const d = result.data;
    box.innerHTML = '<div class="notice ' + (d.valid ? "ok" : "danger") + '">' + d.message +
      (d.variables.length ? '；引用变量：' + d.variables.join("、") : "") + '</div>';
  };

  /** 压力测试 */
  window.runStress = async function (entCode) {
    const form = document.getElementById("stress-form");
    if (!form) return;
    const result = await request("/api/value/" + entCode + "/stress", { body: formData(form) });
    const box = document.getElementById("stress-result");
    if (!result.ok) { toast(result.message, "error"); return; }
    const d = result.data;
    const b = d.base, s = d.stressed;
    let html = '<div class="notice ' + (s.debt_ratio > 70 ? "warn" : "ok") + '">' +
      '情景「' + d.scenario.name + '」：资产负债率由 ' + b.debt_ratio + '% 变为 <b>' +
      s.debt_ratio + '%</b>，利息保障倍数由 ' + b.int_cover + ' 变为 <b>' +
      s.int_cover + '</b>。' + d.verdict + '</div>';
    html += '<table class="tbl compact" style="margin-top:10px"><thead><tr><th>指标</th>' +
      '<th class="num">基准情景</th><th class="num">压力情景</th><th class="num">变动</th></tr></thead><tbody>';
    html += '<tr><td>资产负债率（%）</td><td class="num">' + b.debt_ratio + '</td><td class="num">' +
      s.debt_ratio + '</td><td class="num">' + d.impact.debt_ratio + '</td></tr>';
    html += '<tr><td>利息保障倍数</td><td class="num">' + b.int_cover + '</td><td class="num">' +
      s.int_cover + '</td><td class="num">' + d.impact.int_cover + '</td></tr>';
    html += '<tr><td>净利润（万元）</td><td class="num">' + fmt(b.profit_net) + '</td><td class="num">' +
      fmt(s.profit_net) + '</td><td class="num">' + fmt(d.impact.profit) + '</td></tr>';
    html += '</tbody></table>';
    if (box) { box.style.display = "block"; box.innerHTML = html; }
  };

  /** 报告生成 */
  window.generateReport = async function (templateCode) {
    const fd = new FormData();
    fd.append("template_code", templateCode);
    const periodEl = document.getElementById("report-period");
    if (periodEl) fd.append("period", periodEl.value);
    const result = await request("/api/reports/generate", { body: fd });
    if (!result.ok) { toast(result.message, "error"); return; }
    toast(result.message, "ok");
    setTimeout(() => { window.location.href = "/reports/" + result.data.report_no; }, 700);
  };

  /** 处置任务推进 */
  window.advanceTask = async function (taskNo) {
    const form = document.getElementById("advance-form");
    if (!form) return;
    const result = await request("/api/disposals/" + taskNo + "/advance", { body: formData(form) });
    toast(result.message, result.ok ? "ok" : "error");
    if (result.ok) setTimeout(() => window.location.reload(), 620);
  };

  /** 预警处置发起 */
  window.disposeAlert = async function (alertNo) {
    const form = document.getElementById("dispose-form");
    if (!form) return;
    const result = await request("/api/alerts/" + alertNo + "/dispose", { body: formData(form) });
    toast(result.message, result.ok ? "ok" : "error");
    if (result.ok) setTimeout(() => window.location.reload(), 620);
  };

  /** 等级中文名 */
  const LEVELS = { RED: "重大风险", ORANGE: "较大风险", YELLOW: "一般风险", BLUE: "关注提示", GREEN: "正常" };
  function lastName(code) { return LEVELS[code] || "未分级"; }
  function levelBadge(code) {
    return { RED: "red", ORANGE: "orange", YELLOW: "yellow", BLUE: "blue", GREEN: "green" }[code] || "gray";
  }
  function fmt(v) {
    if (v === null || v === undefined) return "—";
    const n = Number(v);
    if (isNaN(n)) return String(v);
    return Math.abs(n) >= 1000 ? n.toLocaleString("zh-CN", { maximumFractionDigits: 2 }) : n.toFixed(2);
  }
  window.fmtNumber = fmt;

  /** 雷达图绘制：纯 SVG，无第三方依赖 */
  window.drawRadar = function (svgId, points) {
    const svg = document.getElementById(svgId);
    if (!svg || !points || points.length < 3) return;
    const NS = "http://www.w3.org/2000/svg";
    const cx = 150, cy = 132, R = 96;
    const n = points.length;
    const angle = (i) => (Math.PI * 2 * i) / n - Math.PI / 2;
    const max = Math.max.apply(null, points.map(p => Math.max(p.value || 0, p.benchmark || 0, 1)));
    svg.innerHTML = "";
    svg.setAttribute("viewBox", "0 0 300 280");
    // 网格
    for (let ring = 1; ring <= 4; ring++) {
      const pts = [];
      for (let i = 0; i < n; i++) {
        const r = (R * ring) / 4;
        pts.push((cx + r * Math.cos(angle(i))).toFixed(1) + "," + (cy + r * Math.sin(angle(i))).toFixed(1));
      }
      const poly = document.createElementNS(NS, "polygon");
      poly.setAttribute("points", pts.join(" "));
      poly.setAttribute("fill", "none");
      poly.setAttribute("stroke", "#e5eaf1");
      poly.setAttribute("stroke-width", "1");
      svg.appendChild(poly);
    }
    // 轴线与标签
    for (let i = 0; i < n; i++) {
      const line = document.createElementNS(NS, "line");
      line.setAttribute("x1", cx); line.setAttribute("y1", cy);
      line.setAttribute("x2", cx + R * Math.cos(angle(i)));
      line.setAttribute("y2", cy + R * Math.sin(angle(i)));
      line.setAttribute("stroke", "#e5eaf1");
      svg.appendChild(line);
      const tx = cx + (R + 22) * Math.cos(angle(i));
      const ty = cy + (R + 22) * Math.sin(angle(i));
      const text = document.createElementNS(NS, "text");
      text.setAttribute("x", tx); text.setAttribute("y", ty + 4);
      text.setAttribute("text-anchor", "middle");
      text.setAttribute("font-size", "11");
      text.setAttribute("fill", "#5b6675");
      text.textContent = points[i].label;
      svg.appendChild(text);
    }
    // 数据面
    const dataPts = points.map((p, i) => {
      const r = (R * Math.min(1, (p.value || 0) / max));
      return (cx + r * Math.cos(angle(i))).toFixed(1) + "," + (cy + r * Math.sin(angle(i))).toFixed(1);
    });
    const area = document.createElementNS(NS, "polygon");
    area.setAttribute("points", dataPts.join(" "));
    area.setAttribute("fill", "rgba(37,99,235,.18)");
    area.setAttribute("stroke", "#2563eb");
    area.setAttribute("stroke-width", "2");
    svg.appendChild(area);
    // 基准线
    const benchPts = points.map((p, i) => {
      const r = (R * Math.min(1, (p.benchmark || 0) / max));
      return (cx + r * Math.cos(angle(i))).toFixed(1) + "," + (cy + r * Math.sin(angle(i))).toFixed(1);
    });
    const bench = document.createElementNS(NS, "polygon");
    bench.setAttribute("points", benchPts.join(" "));
    bench.setAttribute("fill", "none");
    bench.setAttribute("stroke", "#94a3b8");
    bench.setAttribute("stroke-width", "1.5");
    bench.setAttribute("stroke-dasharray", "4 3");
    svg.appendChild(bench);
    points.forEach(function (p, i) {
      const r = (R * Math.min(1, (p.value || 0) / max));
      const c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", cx + r * Math.cos(angle(i)));
      c.setAttribute("cy", cy + r * Math.sin(angle(i)));
      c.setAttribute("r", "3");
      c.setAttribute("fill", "#2563eb");
      svg.appendChild(c);
    });
  };

  /** 折线图绘制 */
  window.drawLine = function (svgId, series) {
    const svg = document.getElementById(svgId);
    if (!svg || !series || !series.length) return;
    const NS = "http://www.w3.org/2000/svg";
    const W = 560, H = 190, PAD = 34;
    const values = series.map(s => Number(s.value) || 0);
    const max = Math.max.apply(null, values) || 1;
    const min = Math.min.apply(null, values, 0);
    const span = max - min || 1;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.innerHTML = "";
    // 横向网格
    for (let i = 0; i <= 4; i++) {
      const y = PAD + ((H - PAD * 1.4) * i) / 4;
      const line = document.createElementNS(NS, "line");
      line.setAttribute("x1", PAD); line.setAttribute("x2", W - 12);
      line.setAttribute("y1", y); line.setAttribute("y2", y);
      line.setAttribute("stroke", "#eef2f7");
      svg.appendChild(line);
      const t = document.createElementNS(NS, "text");
      t.setAttribute("x", 4); t.setAttribute("y", y + 4);
      t.setAttribute("font-size", "10"); t.setAttribute("fill", "#8a94a6");
      t.textContent = (max - (span * i) / 4).toFixed(1);
      svg.appendChild(t);
    }
    const stepX = (W - PAD - 40) / Math.max(1, series.length - 1);
    const pts = series.map(function (s, i) {
      const x = PAD + stepX * i;
      const y = H - PAD + 10 - ((Number(s.value) - min) / span) * (H - PAD * 1.6);
      return { x: x, y: y, label: s.label || s.period, value: s.value };
    });
    const path = pts.map((p, i) => (i ? "L" : "M") + p.x.toFixed(1) + " " + p.y.toFixed(1)).join(" ");
    const line = document.createElementNS(NS, "path");
    line.setAttribute("d", path);
    line.setAttribute("fill", "none");
    line.setAttribute("stroke", "#2563eb");
    line.setAttribute("stroke-width", "2");
    svg.appendChild(line);
    const areaPath = path + " L" + pts[pts.length - 1].x + " " + (H - PAD + 10) +
      " L" + pts[0].x + " " + (H - PAD + 10) + " Z";
    const area = document.createElementNS(NS, "path");
    area.setAttribute("d", areaPath);
    area.setAttribute("fill", "rgba(37,99,235,.09)");
    svg.appendChild(area);
    pts.forEach(function (p) {
      const c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", p.x); c.setAttribute("cy", p.y);
      c.setAttribute("r", "3"); c.setAttribute("fill", "#fff");
      c.setAttribute("stroke", "#2563eb"); c.setAttribute("stroke-width", "2");
      svg.appendChild(c);
      const t = document.createElementNS(NS, "text");
      t.setAttribute("x", p.x); t.setAttribute("y", H - 8);
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("font-size", "10"); t.setAttribute("fill", "#8a94a6");
      t.textContent = p.label;
      svg.appendChild(t);
    });
  };

  document.addEventListener("DOMContentLoaded", function () {
    bindActions();
    bindFilters();
  });
})();
