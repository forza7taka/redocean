// GitHub Pages での SPA アドレス解決用 (404.html からのリダイレクトを復元する)
// CSP でインラインスクリプトを禁止しているため外部ファイルにしている
;(function () {
  var query = window.location.search
  if (query.indexOf('?p=') !== 0) return
  var route = decodeURIComponent(query.slice(3))
  if (route.charAt(0) !== '/') route = '/' + route
  // 同一オリジンのパスのみ許可 (//evil.example などへのオープンリダイレクト防止)
  if (route.indexOf('//') === 0 || route.indexOf('/\\') === 0) return
  window.history.replaceState(null, '', route)
})()
