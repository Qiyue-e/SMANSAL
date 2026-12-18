<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="csrf-token" content="{{ csrf_token() }}">
  <title>{{ $meta->seo ?? $meta->title ?? $data['school'] }}</title>
  @if($meta)
    <meta name="description" content="{{ $meta->description ?? $meta->summary ?? '' }}">
    <meta property="og:title" content="{{ $meta->seo ?? $meta->title }}">
    <meta property="og:description" content="{{ $meta->description ?? $meta->summary ?? '' }}">
    <meta property="og:image" content="{{ url(isset($meta->share) ? '/media/'.$meta->share : (($meta->image ?? '') ?: '/poster-sekolah.webp')) }}">
  @endif
  <link rel="icon" href="/favicon.svg">
  @if ($data['screen']==='public')
    <link rel="stylesheet" href="/style.css">
    <script src="/prefs.js"></script>
  @else
    <meta name="robots" content="noindex,nofollow">
    <link rel="stylesheet" href="/murid.css">
  @endif
  @if ($data['screen']==='office')
  <link rel="stylesheet" href="/office.css">
  @endif
  @viteReactRefresh
  @vite('resources/js/app.jsx')
</head>
<body class="{{ ['office'=>'office','login'=>'landing','student'=>'inside','staff'=>'management','public'=>''][$data['screen']] }}">
<div id="app"></div>
<script type="application/json" id="initial">{!! json_encode($data, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT | JSON_THROW_ON_ERROR) !!}</script>
</body>
</html>
