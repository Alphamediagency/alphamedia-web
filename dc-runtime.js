/* Alpha Media — tiny runtime that renders the site's design template with React. */
(function () {
  var R = window.React;
  var EVENTS = {
    onclick: 'onClick', onchange: 'onChange', onsubmit: 'onSubmit', oninput: 'onInput',
    onpointerdown: 'onPointerDown', onpointermove: 'onPointerMove', onpointerup: 'onPointerUp',
    onkeydown: 'onKeyDown', onkeyup: 'onKeyUp', onmouseenter: 'onMouseEnter', onmouseleave: 'onMouseLeave',
    onfocus: 'onFocus', onblur: 'onBlur', onscroll: 'onScroll', onload: 'onLoad', onerror: 'onError',
    onplay: 'onPlay', onended: 'onEnded', ontouchstart: 'onTouchStart'
  };
  var ATTR = {
    'class': 'className', 'for': 'htmlFor', tabindex: 'tabIndex', novalidate: 'noValidate',
    autocomplete: 'autoComplete', readonly: 'readOnly', maxlength: 'maxLength', minlength: 'minLength',
    colspan: 'colSpan', rowspan: 'rowSpan', crossorigin: 'crossOrigin', srcset: 'srcSet',
    playsinline: 'playsInline', autoplay: 'autoPlay', allowfullscreen: 'allowFullScreen',
    frameborder: 'frameBorder', referrerpolicy: 'referrerPolicy', enctype: 'encType'
  };
  var BOOL = { disabled: 1, checked: 1, multiple: 1, selected: 1, readOnly: 1, required: 1, autoPlay: 1, playsInline: 1, muted: 1, loop: 1, noValidate: 1, hidden: 1, allowFullScreen: 1 };
  var FULL = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;
  var ANY = /\{\{\s*([^}]+?)\s*\}\}/g;

  function look(scope, path) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    if (/^'.*'$|^".*"$/.test(path)) return path.slice(1, -1);
    var parts = path.split('.');
    var v = scope[parts[0]];
    for (var i = 1; i < parts.length && v != null; i++) v = v[parts[i]];
    return v;
  }
  function interp(str, scope) {
    return str.replace(ANY, function (m, p) { var v = look(scope, p); return v == null ? '' : String(v); });
  }
  function styleObj(str) {
    var o = {};
    str.split(';').forEach(function (d) {
      var i = d.indexOf(':'); if (i < 0) return;
      var k = d.slice(0, i).trim(), v = d.slice(i + 1).trim(); if (!k) return;
      o[k.indexOf('--') === 0 ? k : k.replace(/-([a-z])/g, function (m, c) { return c.toUpperCase(); })] = v;
    });
    return o;
  }
  function compile(n) {
    if (n.nodeType === 3) return { t: 'x', v: n.nodeValue };
    if (n.nodeType !== 1) return null;
    var attrs = [];
    for (var i = 0; i < n.attributes.length; i++) attrs.push([n.attributes[i].name, n.attributes[i].value]);
    var src = n.localName === 'template' ? n.content : n;
    var kids = [];
    for (var j = 0; j < src.childNodes.length; j++) { var c = compile(src.childNodes[j]); if (c) kids.push(c); }
    return { t: 'e', tag: n.localName, attrs: attrs, kids: kids };
  }
  function attr(node, name) {
    for (var i = 0; i < node.attrs.length; i++) if (node.attrs[i][0] === name) return node.attrs[i][1];
    return '';
  }
  function holeOf(node, name, scope) {
    var a = attr(node, name), m = FULL.exec(a);
    return m ? look(scope, m[1]) : a;
  }
  function kids(list, scope) {
    var out = [];
    for (var i = 0; i < list.length; i++) out.push(render(list[i], scope, i));
    return out;
  }
  function render(node, scope, key) {
    if (node.t === 'x') return node.v.indexOf('{{') >= 0 ? interp(node.v, scope) : node.v;
    var tag = node.tag;
    if (tag === 'sc-for') {
      var list = holeOf(node, 'list', scope) || [];
      var as = attr(node, 'as') || 'item';
      return R.createElement(R.Fragment, { key: key }, list.map(function (item, i) {
        var s = Object.create(scope); s[as] = item; s.$index = i;
        return R.createElement(R.Fragment, { key: i }, kids(node.kids, s));
      }));
    }
    if (tag === 'sc-if') {
      return holeOf(node, 'value', scope) ? R.createElement(R.Fragment, { key: key }, kids(node.kids, scope)) : null;
    }
    if (tag === 'helmet') return null;
    var props = { key: key };
    for (var i = 0; i < node.attrs.length; i++) {
      var name = node.attrs[i][0], raw = node.attrs[i][1];
      if (name.indexOf('hint-') === 0) continue;
      var m = FULL.exec(raw), v = m ? look(scope, m[1]) : (raw.indexOf('{{') >= 0 ? interp(raw, scope) : raw);
      var low = name.toLowerCase();
      if (EVENTS[low]) { props[EVENTS[low]] = v; continue; }
      if (low === 'style') { props.style = typeof v === 'string' ? styleObj(v) : v; continue; }
      if (low === 'ref') { props.ref = v; continue; }
      var pn = ATTR[low] || name;
      if (BOOL[pn]) { v = v === true || v === '' || v === pn.toLowerCase() || v === 'true' || (v && v !== 'false' && typeof v !== 'string'); if (!v) continue; }
      if (pn === 'value' && v == null) v = '';
      props[pn] = v;
    }
    var ch = kids(node.kids, scope);
    if (tag === 'textarea' || ch.length === 0) return R.createElement(tag, props);
    return R.createElement.apply(null, [tag, props].concat(ch));
  }

  var tree = null;
  function root() {
    if (!tree) tree = compile(document.getElementById('dc-tpl')).kids;
    return tree;
  }
  window.DCLogic = class DCLogic extends R.Component {
    render() { return R.createElement(R.Fragment, null, kids(root(), this.renderVals())); }
  };
  window.DCMount = function (C) {
    var props = {};
    var h = (location.hash || '').replace('#', '');
    if (['admin', 'club', 'servicios', 'blog', 'nosotros', 'unete', 'proyecto', 'portafolio'].indexOf(h) >= 0) props.startRoute = h;
    window.ReactDOM.createRoot(document.getElementById('app')).render(R.createElement(C, props));
  };
})();
