<?php

use App\Services\ThemeService;
use App\Services\UpdateService;
use App\Support\LandingFacts;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\File;

/*
|--------------------------------------------------------------------------
| Web Routes
|--------------------------------------------------------------------------
|
| Here is where you can register web routes for your application. These
| routes are loaded by the RouteServiceProvider within a group which
| contains the "web" middleware group. Now create something great!
|
*/


Route::get('/', function (Request $request) {
    if (admin_setting('app_url') && admin_setting('safe_mode_enable', 0)) {
        $requestHost = $request->getHost();
        $configHost = parse_url(admin_setting('app_url'), PHP_URL_HOST);
        
        if ($requestHost !== $configHost) {
            abort(403);
        }
    }

    $theme = admin_setting('frontend_theme', 'Xboard');
    $themeService = new ThemeService();

    try {
        if (!$themeService->exists($theme)) {
            if ($theme !== 'Xboard') {
                Log::warning('Theme not found, switching to default theme', ['theme' => $theme]);
                $theme = 'Xboard';
                admin_setting(['frontend_theme' => $theme]);
            }
            $themeService->switch($theme);
        }

        if (!$themeService->getThemeViewPath($theme)) {
            throw new Exception('主题视图文件不存在');
        }

        $publicThemePath = public_path('theme/' . $theme);
        if (!File::exists($publicThemePath)) {
            $themePath = $themeService->getThemePath($theme);
            if (!$themePath || !File::copyDirectory($themePath, $publicThemePath)) {
                throw new Exception('主题初始化失败');
            }
            Log::info('Theme initialized in public directory', ['theme' => $theme]);
        }

        $renderParams = [
            'title' => admin_setting('app_name', 'Xboard'),
            'theme' => $theme,
            'version' => app(UpdateService::class)->getCurrentVersion(),
            'description' => admin_setting('app_description', 'Xboard is best'),
            'logo' => admin_setting('logo'),
            'theme_config' => $themeService->getConfig($theme)
        ];
        // 星屿StarLink 定制：访客看落地页，已登录用户进原 SPA。
        // 登录态判定用 sl_logged_in cookie（主题层 JS 在登录/退出时同步维护，
        // 见 theme/Xboard/dashboard.blade.php）；SPA 仍用 localStorage token 做接口鉴权，
        // cookie 只决定首屏渲染哪个视图，即使失效也不影响鉴权。
        // 落地页自身也带兜底：localStorage 里有 token 或 hash 是登录/注册路由时，
        // 会在页内直接启动 SPA。
        if ($request->cookie('sl_logged_in')) {
            return view('theme::' . $theme . '.dashboard', $renderParams);
        }
        // 落地页上的节点数、覆盖地区、返佣比例等从节点表和后台设置实时读取，避免文案过时
        $renderParams['landing'] = LandingFacts::get();
        return view('theme::' . $theme . '.landing', $renderParams);
    } catch (Exception $e) {
        Log::error('Theme rendering failed', [
            'theme' => $theme,
            'error' => $e->getMessage()
        ]);
        abort(500, '主题加载失败');
    }
});

// 后台入口：/{secure_path} 是新版后台；旧版后台保留在 /{secure_path}/legacy 作为备用，两者共用登录态
$adminSecurePath = admin_setting('secure_path', admin_setting('frontend_admin_path', hash('crc32b', config('app.key'))));

Route::get('/' . $adminSecurePath, function () use ($adminSecurePath) {
    return view('admin-next', [
        'title' => admin_setting('app_name', 'XBoard'),
        'version' => app(UpdateService::class)->getCurrentVersion(),
        'logo' => admin_setting('logo'),
        'secure_path' => $adminSecurePath,
    ]);
});

//TODO:: 兼容
Route::get('/' . $adminSecurePath . '/legacy', function () use ($adminSecurePath) {
    return view('admin', [
        'title' => admin_setting('app_name', 'XBoard'),
        'theme_sidebar' => admin_setting('frontend_theme_sidebar', 'light'),
        'theme_header' => admin_setting('frontend_theme_header', 'dark'),
        'theme_color' => admin_setting('frontend_theme_color', 'default'),
        'background_url' => admin_setting('frontend_background_url'),
        'version' => app(UpdateService::class)->getCurrentVersion(),
        'logo' => admin_setting('logo'),
        'secure_path' => $adminSecurePath,
    ]);
});

// 过渡期的新版后台地址 /{secure_path}/next，保留为跳转，旧书签继续可用（浏览器会带上 # 后面的页面路径）
Route::redirect('/' . $adminSecurePath . '/next', '/' . $adminSecurePath, 302);

// 邀请奖励管理页（独立 Blade 页，后台登录态经 localStorage 的 admin token 调管理接口；无 token 时提示先登录后台）
Route::get('/' . $adminSecurePath . '/invite-rewards', function () use ($adminSecurePath) {
    return view('admin.invite-rewards', [
        'title' => admin_setting('app_name', 'XBoard'),
        'secure_path' => $adminSecurePath,
    ]);
});

Route::get('/' . (admin_setting('subscribe_path', 's')) . '/{token}', [\App\Http\Controllers\V1\Client\ClientController::class, 'subscribe'])
    ->middleware('client')
    ->name('client.subscribe');