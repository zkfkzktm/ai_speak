// 그림과 음성 보관용 Worker. 외부 주소 없이 앱 Worker만 호출
export const serve = (files) => ({
  fetch(request) {
    const { pathname } = new URL(request.url);
    if (!Object.hasOwn(files, pathname)) return new Response('not found', { status: 404 });
    const { type, base64 } = files[pathname];
    return new Response(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)), {
      headers: { 'content-type': type, 'cache-control': 'public, max-age=604800', 'x-content-type-options': 'nosniff' },
    });
  },
});
