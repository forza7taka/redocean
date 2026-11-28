// Web サイトをサブディレクトリに配置する場合は SEGMENT_COUNT を 1 にする
;(function () {
  var SEGMENT_COUNT = 0
  var loc = window.location
  var path = loc.pathname.slice(1) + loc.search + loc.hash
  var segments = path.split('/')
  var base = segments.slice(0, SEGMENT_COUNT).join('/')
  var param = segments.slice(SEGMENT_COUNT).join('/')
  loc.replace(loc.origin + '/' + base + (base ? '/' : '') + '?p=' + encodeURIComponent(param))
})()
