<!doctype html>
<<<<<<< HEAD
<html lang="vi-VN">
=======
<html lang="zh-CN">
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d

<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,minimum-scale=1,user-scalable=no" />
  <title>{{$title}}</title>
<<<<<<< HEAD
  <script>
    try {
      if (localStorage.getItem('VUE_NAIVE_LOCALE') === null) {
        localStorage.setItem('VUE_NAIVE_LOCALE', JSON.stringify({
          value: 'vi-VN',
          time: Date.now(),
          expire: null
        }));
      }
    } catch (e) {
      // Let the application handle browsers where storage is unavailable.
    }
  </script>
=======
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
  <script type="module" crossorigin src="/theme/{{$theme}}/assets/umi.js"></script>
</head>

<body>

  <script>
    window.routerBase = "/";
    window.settings = {
      title: '{{$title}}',
      assets_path: '/theme/{{$theme}}/assets',
      theme: {
        color: '{{ $theme_config['theme_color'] ?? "default" }}',
      },
      version: '{{$version}}',
      background_url: '{{$theme_config['background_url']}}',
      description: '{{$description}}',
      i18n: [
        'zh-CN',
        'en-US',
        'ja-JP',
        'vi-VN',
        'ko-KR',
        'zh-TW',
        'fa-IR'
      ],
      logo: '{{$logo}}'
    }
  </script>
  <div id="app"></div>
  {!! $theme_config['custom_html'] !!}
</body>

</html>