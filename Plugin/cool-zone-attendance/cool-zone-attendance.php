<?php
/**
 * Plugin Name: Attendance
 * Description: Attendance, employee, leave and reporting tools with Google sign-in and Supabase.
 * Version: 1.0.1
 * Author: BizSkill
 * Requires at least: 6.2
 * Requires PHP: 7.4
 * License: GPL-2.0-or-later
 */
if (!defined('ABSPATH')) { exit; }
final class CZ_Attendance_Plugin {
    const OPTION = 'cz_attendance_connection';
    public static function defaults() { return array('url' => '', 'key' => ''); }
    public static function app_url() { return add_query_arg('cz_attendance_app', '1', home_url('/')); }
    public static function activate() {
        add_option(self::OPTION, self::defaults());
        $page = get_post((int)get_option('cz_attendance_page_id'));
        if (!$page || $page->post_status === 'trash') {
            $id = wp_insert_post(array('post_title'=>'Attendance', 'post_name'=>'attendance', 'post_content'=>'[cool_zone_attendance]', 'post_status'=>'publish', 'post_type'=>'page'), true);
            if (!is_wp_error($id)) { update_option('cz_attendance_page_id', $id); }
        }
    }
    public static function init() {
        add_shortcode('cool_zone_attendance', array(__CLASS__, 'shortcode'));
        add_action('admin_menu', array(__CLASS__, 'menu'));
        add_action('admin_init', array(__CLASS__, 'settings'));
        add_action('init', array(__CLASS__, 'update_launcher_page'), 20);
        add_action('template_redirect', array(__CLASS__, 'app'), 0);
    }
    public static function update_launcher_page() {
        $id = (int)get_option('cz_attendance_page_id');
        $page = $id ? get_post($id) : null;
        if ($page && $page->post_type === 'page' && $page->post_status !== 'trash' && ($page->post_title !== 'Attendance' || $page->post_name !== 'attendance')) {
            wp_update_post(array('ID'=>$id, 'post_title'=>'Attendance', 'post_name'=>'attendance'));
        }
    }
    public static function menu() { add_menu_page('Attendance','Attendance','manage_options','cz-attendance',array(__CLASS__,'admin'),'dashicons-clock',26); }
    public static function settings() { register_setting('cz_attendance', self::OPTION, array('sanitize_callback'=>array(__CLASS__,'sanitize'), 'default'=>self::defaults())); }
    public static function sanitize($input) {
        $old = get_option(self::OPTION, self::defaults());
        $url = esc_url_raw(trim((string)($input['url'] ?? '')), array('https'));
        $key = sanitize_text_field($input['key'] ?? '');
        $parts = explode('.', $key);
        $claims = count($parts) === 3 ? json_decode(base64_decode(strtr($parts[1], '-_', '+/')), true) : null;
        $public = strpos($key, 'sb_publishable_') === 0 || (is_array($claims) && ($claims['role'] ?? '') === 'anon');
        if (!$url || !wp_parse_url($url, PHP_URL_HOST) || !$public) { add_settings_error(self::OPTION,'invalid','Enter an HTTPS Supabase URL and a public anon/publishable key. Never use a service-role or secret key.'); return $old; }
        return array('url'=>rtrim($url,'/'), 'key'=>$key);
    }
    public static function admin() {
        if (!current_user_can('manage_options')) { return; }
        $options = wp_parse_args(get_option(self::OPTION), self::defaults());
        echo '<div class="wrap"><h1>Attendance</h1>'; settings_errors();
        echo '<p>Connect to your existing Supabase project to use the same employees, attendance and leaves. The plugin does not create or migrate data on activation.</p><form method="post" action="options.php">';
        settings_fields('cz_attendance');
        echo '<table class="form-table"><tr><th><label for="cz-url">Supabase project URL</label></th><td><input class="regular-text" type="url" required id="cz-url" name="'.esc_attr(self::OPTION).'[url]" value="'.esc_attr($options['url']).'"></td></tr><tr><th><label for="cz-key">Public anon / publishable key</label></th><td><input class="large-text" required id="cz-key" name="'.esc_attr(self::OPTION).'[key]" value="'.esc_attr($options['key']).'"><p class="description">Public client key only. Supabase row-level security and existing user authorization remain in effect.</p></td></tr></table>';
        submit_button('Save connection'); echo '</form><h2>Google sign-in setup</h2><p>Add this exact URL to Supabase → Authentication → URL Configuration → Redirect URLs. Keep all existing redirects.</p><code>'.esc_html(self::app_url()).'</code><p><a class="button button-primary" target="_blank" rel="noopener" href="'.esc_url(self::app_url()).'">Open Attendance App</a></p><p>Shortcode: <code>[cool_zone_attendance]</code>. WordPress administrators manage this connection; app Admin/Employee permissions continue to come from Supabase.</p></div>';
    }
    public static function shortcode() { return '<div class="cz-attendance-launcher"><a href="'.esc_url(self::app_url()).'">Open Attendance</a></div>'; }
    public static function app() {
        if (!isset($_GET['cz_attendance_app']) || (string)$_GET['cz_attendance_app'] !== '1') { return; }
        $options = wp_parse_args(get_option(self::OPTION), self::defaults());
        if (empty($options['url']) || empty($options['key'])) { wp_die('Attendance is not configured yet. Ask your WordPress administrator to save the Supabase connection.', 'Attendance', array('response'=>503)); }
        status_header(200); nocache_headers(); header('Content-Type: text/html; charset=UTF-8'); header('Referrer-Policy: same-origin'); header('X-Content-Type-Options: nosniff');
        $config = array('supabaseUrl'=>$options['url'], 'supabaseKey'=>$options['key'], 'appUrl'=>self::app_url());
        echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Attendance</title><link rel="stylesheet" href="'.esc_url(plugins_url('assets/app.css',__FILE__)).'?ver=1.0.1"></head><body><div id="root"></div><script>window.CZ_ATTENDANCE_CONFIG='.wp_json_encode($config, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT).';</script><script type="module" src="'.esc_url(plugins_url('assets/app.js',__FILE__)).'?ver=1.0.1"></script></body></html>';
        exit;
    }
}
register_activation_hook(__FILE__, array('CZ_Attendance_Plugin','activate'));
CZ_Attendance_Plugin::init();
