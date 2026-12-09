<?php
/**
 * Plugin Name: Attendance
 * Description: Employee attendance, leave and reporting using this WordPress site's SQL database.
 * Version: 2.0.1
 * Author: BizSkill
 * Requires at least: 6.2
 * Requires PHP: 7.4
 * License: GPL-2.0-or-later
 */
if (!defined('ABSPATH')) { exit; }

final class BizSkill_Attendance_Plugin {
    const SCHEMA_VERSION = '2.0.0';
    const API_NAMESPACE = 'bizskill-attendance/v1';
    const PAGE_OPTION = 'cz_attendance_page_id';

    private static function table($name) {
        global $wpdb;
        return $wpdb->prefix . 'bizskill_attendance_' . $name;
    }

    public static function boot() {
        add_action('plugins_loaded', array(__CLASS__, 'maybe_install_schema'));
        add_action('init', array(__CLASS__, 'register_shortcode'));
        add_action('init', array(__CLASS__, 'update_launcher_page'), 20);
        add_action('admin_menu', array(__CLASS__, 'menu'));
        add_action('rest_api_init', array(__CLASS__, 'register_routes'));
        add_action('template_redirect', array(__CLASS__, 'serve_app'), 0);
    }

    public static function activate() {
        self::install_schema();
        $page_id = (int)get_option(self::PAGE_OPTION);
        $page = $page_id ? get_post($page_id) : null;
        if (!$page || $page->post_status === 'trash') {
            $id = wp_insert_post(array(
                'post_title' => 'Attendance', 'post_name' => 'attendance',
                'post_content' => '[cool_zone_attendance]', 'post_status' => 'publish', 'post_type' => 'page'
            ), true);
            if (!is_wp_error($id)) { update_option(self::PAGE_OPTION, $id); }
        }
    }

    public static function maybe_install_schema() {
        if (get_option('bizskill_attendance_schema_version') !== self::SCHEMA_VERSION) {
            self::install_schema();
            // Remove only this plugin's obsolete Supabase connection setting. Existing site content and users remain untouched.
            delete_option('cz_attendance_connection');
        }
    }

    private static function install_schema() {
        global $wpdb;
        require_once ABSPATH . 'wp-admin/includes/upgrade.php';
        $charset = $wpdb->get_charset_collate();
        $users = self::table('users');
        $departments = self::table('departments');
        $designations = self::table('designations');
        $festivals = self::table('festivals');
        $attendance = self::table('attendance');
        $leaves = self::table('leaves');
        $settings = self::table('settings');
        dbDelta("CREATE TABLE $users (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            wp_user_id bigint(20) unsigned NULL,
            name varchar(190) NOT NULL,
            email varchar(190) NOT NULL,
            phone varchar(60) NULL,
            salary decimal(12,2) NULL,
            department_id bigint(20) unsigned NULL,
            designation_id bigint(20) unsigned NULL,
            joining_date date NULL,
            address text NULL,
            user_type varchar(20) NOT NULL DEFAULT 'Employee',
            in_time time NULL,
            out_time time NULL,
            status varchar(20) NOT NULL DEFAULT 'active',
            created_at datetime NOT NULL,
            PRIMARY KEY  (id),
            UNIQUE KEY wp_user_id (wp_user_id),
            UNIQUE KEY email (email),
            KEY user_type (user_type)
        ) $charset;");
        dbDelta("CREATE TABLE $departments (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            name varchar(190) NOT NULL,
            description text NULL,
            created_at datetime NOT NULL,
            PRIMARY KEY  (id),
            KEY name (name)
        ) $charset;");
        dbDelta("CREATE TABLE $designations (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            name varchar(190) NOT NULL,
            level varchar(100) NULL,
            created_at datetime NOT NULL,
            PRIMARY KEY  (id),
            KEY name (name)
        ) $charset;");
        dbDelta("CREATE TABLE $festivals (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            name varchar(190) NOT NULL,
            date date NOT NULL,
            type varchar(100) NULL,
            created_at datetime NOT NULL,
            PRIMARY KEY  (id),
            KEY festival_date (date)
        ) $charset;");
        dbDelta("CREATE TABLE $attendance (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            user_id bigint(20) unsigned NOT NULL,
            date date NOT NULL,
            status varchar(30) NOT NULL DEFAULT 'present',
            time_in time NULL,
            time_out time NULL,
            late_reason text NULL,
            early_reason text NULL,
            latitude_in decimal(10,7) NULL,
            longitude_in decimal(10,7) NULL,
            address_in text NULL,
            latitude_out decimal(10,7) NULL,
            longitude_out decimal(10,7) NULL,
            address_out text NULL,
            created_at datetime NOT NULL,
            PRIMARY KEY  (id),
            UNIQUE KEY user_attendance_date (user_id,date),
            KEY attendance_date (date)
        ) $charset;");
        dbDelta("CREATE TABLE $leaves (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            user_id bigint(20) unsigned NOT NULL,
            start_date date NOT NULL,
            end_date date NOT NULL,
            type varchar(100) NOT NULL,
            reason text NULL,
            status varchar(30) NOT NULL DEFAULT 'pending',
            created_at datetime NOT NULL,
            PRIMARY KEY  (id),
            KEY leave_user (user_id),
            KEY leave_dates (start_date,end_date)
        ) $charset;");
        dbDelta("CREATE TABLE $settings (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            setting_key varchar(100) NOT NULL,
            setting_value longtext NOT NULL,
            updated_at datetime NOT NULL,
            PRIMARY KEY  (id),
            UNIQUE KEY setting_key (setting_key)
        ) $charset;");
        update_option('bizskill_attendance_schema_version', self::SCHEMA_VERSION, false);
    }

    public static function register_shortcode() {
        add_shortcode('cool_zone_attendance', array(__CLASS__, 'shortcode'));
    }

    public static function update_launcher_page() {
        $id = (int)get_option(self::PAGE_OPTION);
        $page = $id ? get_post($id) : null;
        if ($page && $page->post_type === 'page' && $page->post_status !== 'trash' && ($page->post_title !== 'Attendance' || $page->post_name !== 'attendance')) {
            wp_update_post(array('ID' => $id, 'post_title' => 'Attendance', 'post_name' => 'attendance'));
        }
    }

    public static function menu() {
        add_menu_page('Attendance', 'Attendance', 'manage_options', 'bizskill-attendance', array(__CLASS__, 'admin_page'), 'dashicons-clock', 26);
    }

    public static function admin_page() {
        if (!current_user_can('manage_options')) { return; }
        global $wpdb;
        $connected = (string)$wpdb->get_var('SELECT 1') === '1';
        echo '<div class="wrap"><h1>Attendance</h1>';
        echo '<p>Attendance records are stored in this WordPress site\'s SQL database. The plugin does not connect to Supabase or import external data.</p>';
        echo '<p><strong>Database status:</strong> ' . ($connected ? 'Connected' : 'Not available') . '</p>';
        echo '<p><strong>Sign-in:</strong> WordPress user accounts. Give each employee a WordPress account to let them sign in.</p>';
        echo '<p><strong>Separate page:</strong> <a href="' . esc_url(get_permalink((int)get_option(self::PAGE_OPTION))) . '" target="_blank" rel="noopener">Attendance</a></p>';
        echo '<p><a class="button button-primary" href="' . esc_url(self::app_url()) . '" target="_blank" rel="noopener">Open Attendance</a></p>';
        echo '<p>Shortcode: <code>[cool_zone_attendance]</code></p></div>';
    }

    public static function app_url() {
        $page_id = (int)get_option(self::PAGE_OPTION);
        $url = $page_id && get_post_status($page_id) === 'publish' ? get_permalink($page_id) : false;
        return $url ? $url : add_query_arg('bizskill_attendance_app', '1', home_url('/'));
    }

    public static function shortcode() {
        return '<p><a href="' . esc_url(self::app_url()) . '">Open Attendance</a></p>';
    }

    public static function serve_app() {
        $legacy_url = isset($_GET['bizskill_attendance_app']) && is_scalar($_GET['bizskill_attendance_app']) && (string)$_GET['bizskill_attendance_app'] === '1';
        $page_id = (int)get_option(self::PAGE_OPTION);
        // WordPress also resolves a static front page through is_page().
        $attendance_page = $page_id > 0 && is_page($page_id) && !is_feed() && !is_embed();
        if (!$legacy_url && !$attendance_page) { return; }
        if (get_option('bizskill_attendance_schema_version') !== self::SCHEMA_VERSION) { self::install_schema(); }
        status_header(200); nocache_headers();
        header('Content-Type: text/html; charset=UTF-8');
        header('Referrer-Policy: same-origin');
        header('X-Content-Type-Options: nosniff');
        $config = array(
            'restUrl' => esc_url_raw(rest_url(self::API_NAMESPACE . '/')),
            'nonce' => wp_create_nonce('wp_rest'),
            'appUrl' => self::app_url(),
            'passwordResetUrl' => wp_lostpassword_url(self::app_url()),
        );
        echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Attendance</title><link rel="stylesheet" href="' . esc_url(plugins_url('assets/app.css', __FILE__)) . '?ver=2.0.1"></head><body><div id="root"></div><script>window.CZ_ATTENDANCE_CONFIG=' . wp_json_encode($config, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . ';</script><script type="module" src="' . esc_url(plugins_url('assets/app.js', __FILE__)) . '?ver=2.0.1"></script></body></html>';
        exit;
    }

    public static function register_routes() {
        register_rest_route(self::API_NAMESPACE, '/login', array('methods' => 'POST', 'callback' => array(__CLASS__, 'login'), 'permission_callback' => '__return_true'));
        register_rest_route(self::API_NAMESPACE, '/logout', array('methods' => 'POST', 'callback' => array(__CLASS__, 'logout'), 'permission_callback' => array(__CLASS__, 'logged_in')));
        register_rest_route(self::API_NAMESPACE, '/me', array('methods' => 'GET', 'callback' => array(__CLASS__, 'me'), 'permission_callback' => array(__CLASS__, 'logged_in')));
        register_rest_route(self::API_NAMESPACE, '/data', array('methods' => 'GET', 'callback' => array(__CLASS__, 'data'), 'permission_callback' => array(__CLASS__, 'logged_in')));
        register_rest_route(self::API_NAMESPACE, '/records/(?P<table>[a-z_]+)', array('methods' => 'POST', 'callback' => array(__CLASS__, 'create_record'), 'permission_callback' => array(__CLASS__, 'logged_in')));
        register_rest_route(self::API_NAMESPACE, '/records/(?P<table>[a-z_]+)/(?P<id>\d+)', array(
            array('methods' => 'PUT', 'callback' => array(__CLASS__, 'update_record'), 'permission_callback' => array(__CLASS__, 'logged_in')),
            array('methods' => 'DELETE', 'callback' => array(__CLASS__, 'delete_record'), 'permission_callback' => array(__CLASS__, 'logged_in')),
        ));
        register_rest_route(self::API_NAMESPACE, '/settings/(?P<key>[a-zA-Z0-9_-]+)', array('methods' => 'POST', 'callback' => array(__CLASS__, 'save_setting'), 'permission_callback' => array(__CLASS__, 'logged_in')));
    }

    public static function logged_in() { return is_user_logged_in(); }

    public static function login($request) {
        $login = sanitize_text_field((string)$request->get_param('email'));
        $password = (string)$request->get_param('password');
        if ($login === '' || $password === '') { return new WP_Error('missing_credentials', 'Enter your WordPress email and password.', array('status' => 400)); }
        $creds = array('user_login' => $login, 'user_password' => $password, 'remember' => true);
        $wp_user = wp_signon($creds, is_ssl());
        if (is_wp_error($wp_user)) { return new WP_Error('invalid_credentials', 'Email or password is incorrect.', array('status' => 401)); }
        wp_set_current_user($wp_user->ID);
        $app_user = self::profile_for_wp_user($wp_user, true);
        if (is_wp_error($app_user)) { wp_logout(); return $app_user; }
        return rest_ensure_response(array('user' => self::public_wp_user($wp_user), 'appUser' => $app_user, 'nonce' => wp_create_nonce('wp_rest')));
    }

    public static function me() {
        $wp_user = wp_get_current_user();
        $app_user = self::profile_for_wp_user($wp_user, true);
        if (is_wp_error($app_user)) { return $app_user; }
        return rest_ensure_response(array('user' => self::public_wp_user($wp_user), 'appUser' => $app_user, 'nonce' => wp_create_nonce('wp_rest')));
    }

    public static function logout() {
        wp_logout();
        return rest_ensure_response(array('success' => true));
    }

    private static function public_wp_user($user) {
        return array('id' => (int)$user->ID, 'email' => $user->user_email, 'name' => $user->display_name, 'login' => $user->user_login);
    }

    private static function profile_for_wp_user($wp_user, $create_admin) {
        global $wpdb;
        $table = self::table('users');
        $profile = $wpdb->get_row($wpdb->prepare("SELECT * FROM $table WHERE wp_user_id = %d", $wp_user->ID), ARRAY_A);
        if (!$profile && $wp_user->user_email) {
            $profile = $wpdb->get_row($wpdb->prepare("SELECT * FROM $table WHERE email = %s", $wp_user->user_email), ARRAY_A);
            if ($profile && empty($profile['wp_user_id'])) {
                $wpdb->update($table, array('wp_user_id' => $wp_user->ID), array('id' => $profile['id']));
                $profile['wp_user_id'] = $wp_user->ID;
            }
        }
        $is_site_admin = user_can($wp_user, 'manage_options');
        if (!$profile && $is_site_admin && $create_admin) {
            $wpdb->insert($table, array(
                'wp_user_id' => $wp_user->ID, 'name' => $wp_user->display_name ?: $wp_user->user_login,
                'email' => $wp_user->user_email, 'user_type' => 'Admin', 'status' => 'active',
                'created_at' => current_time('mysql', true),
            ));
            $profile = $wpdb->get_row($wpdb->prepare("SELECT * FROM $table WHERE wp_user_id = %d", $wp_user->ID), ARRAY_A);
        }
        if (!$profile || strtolower((string)$profile['status']) !== 'active') {
            return new WP_Error('not_authorized', 'This WordPress account is not assigned an active Attendance profile.', array('status' => 403));
        }
        if ($is_site_admin && $profile['user_type'] !== 'Admin') {
            $wpdb->update($table, array('user_type' => 'Admin'), array('id' => $profile['id']));
            $profile['user_type'] = 'Admin';
        }
        return self::format_row('users', $profile);
    }

    private static function is_app_admin($app_user) {
        return user_can(wp_get_current_user(), 'manage_options') || ($app_user && $app_user['userType'] === 'Admin');
    }

    private static function current_app_user() {
        $wp_user = wp_get_current_user();
        if (!$wp_user || !$wp_user->ID) { return new WP_Error('not_logged_in', 'Please sign in.', array('status' => 401)); }
        return self::profile_for_wp_user($wp_user, true);
    }

    private static function require_admin($app_user) {
        if (is_wp_error($app_user)) { return $app_user; }
        return self::is_app_admin($app_user) ? true : new WP_Error('forbidden', 'Only Attendance administrators can make this change.', array('status' => 403));
    }

    public static function data() {
        global $wpdb;
        $app_user = self::current_app_user();
        if (is_wp_error($app_user)) { return $app_user; }
        $admin = self::is_app_admin($app_user);
        $read = function($resource, $where = '') use ($wpdb) {
            $table = self::table($resource);
            $sql = "SELECT * FROM $table" . ($where ? " WHERE $where" : '') . ' ORDER BY id DESC';
            $rows = $wpdb->get_results($sql, ARRAY_A);
            return array_map(function($row) use ($resource) { return self::format_row($resource, $row); }, $rows ?: array());
        };
        $data = array(
            'users' => $admin ? $read('users') : array($app_user),
            'departments' => $read('departments'),
            'designations' => $read('designations'),
            'festivals' => $read('festivals'),
            'attendance' => $admin ? $read('attendance') : $read('attendance', $wpdb->prepare('user_id = %d', $app_user['id'])),
            'leaves' => $admin ? $read('leaves') : $read('leaves', $wpdb->prepare('user_id = %d', $app_user['id'])),
            'settings' => array(),
        );
        foreach ($read('settings') as $setting) { $data['settings'][$setting['key']] = $setting['value']; }
        return rest_ensure_response($data);
    }

    private static function field_map() {
        return array(
            'users' => array('name'=>'name','email'=>'email','phone'=>'phone','salary'=>'salary','department_id'=>'department_id','designation_id'=>'designation_id','joiningDate'=>'joining_date','address'=>'address','userType'=>'user_type','in_time'=>'in_time','out_time'=>'out_time','status'=>'status'),
            'attendance' => array('user_id'=>'user_id','date'=>'date','status'=>'status','timeIn'=>'time_in','timeOut'=>'time_out','lateReason'=>'late_reason','earlyReason'=>'early_reason','latitude_in'=>'latitude_in','longitude_in'=>'longitude_in','address_in'=>'address_in','latitude_out'=>'latitude_out','longitude_out'=>'longitude_out','address_out'=>'address_out'),
            'departments' => array('name'=>'name','description'=>'description'),
            'designations' => array('name'=>'name','level'=>'level'),
            'festivals' => array('name'=>'name','date'=>'date','type'=>'type'),
            'leaves' => array('user_id'=>'user_id','startDate'=>'start_date','endDate'=>'end_date','type'=>'type','reason'=>'reason','status'=>'status'),
        );
    }

    private static function format_row($resource, $row) {
        if ($resource === 'settings') {
            $value = json_decode($row['setting_value'], true);
            return array('id'=>(string)$row['id'], 'key'=>$row['setting_key'], 'value'=>json_last_error() === JSON_ERROR_NONE ? $value : $row['setting_value']);
        }
        $out = array('id'=>(string)$row['id']);
        foreach (self::field_map()[$resource] as $public => $column) {
            if (array_key_exists($column, $row)) { $out[$public] = $row[$column]; }
        }
        if ($resource === 'users') {
            if ($out['salary'] === null) { $out['salary'] = ''; }
            $out['department_id'] = $out['department_id'] === null ? '' : (string)$out['department_id'];
            $out['designation_id'] = $out['designation_id'] === null ? '' : (string)$out['designation_id'];
        }
        if (isset($out['user_id'])) $out['user_id'] = (string)$out['user_id'];
        return $out;
    }

    private static function sanitize_record($resource, $input) {
        $map = self::field_map();
        if (!isset($map[$resource]) || !is_array($input)) { return new WP_Error('bad_record', 'Invalid record.', array('status' => 400)); }
        $out = array();
        foreach ($map[$resource] as $public => $column) {
            if (!array_key_exists($public, $input)) { continue; }
            $value = $input[$public];
            if ($value === '' || $value === null) { $out[$column] = null; continue; }
            if (in_array($public, array('salary','latitude_in','longitude_in','latitude_out','longitude_out'), true)) {
                if (!is_numeric($value)) { return new WP_Error('invalid_number', 'Enter a valid number.', array('status' => 400)); }
                $out[$column] = (float)$value;
            } elseif (in_array($public, array('user_id','department_id','designation_id'), true)) {
                if (!ctype_digit((string)$value)) { return new WP_Error('invalid_id', 'Invalid record reference.', array('status' => 400)); }
                $out[$column] = (int)$value;
            } elseif (in_array($public, array('date','joiningDate','startDate','endDate'), true)) {
                $out[$column] = sanitize_text_field((string)$value);
            } elseif ($public === 'email') {
                $email = sanitize_email((string)$value);
                if (!$email || !is_email($email)) { return new WP_Error('invalid_email', 'Enter a valid email address.', array('status' => 400)); }
                $out[$column] = $email;
            } elseif (in_array($public, array('address','address_in','address_out','description','reason','lateReason','earlyReason'), true)) {
                $out[$column] = sanitize_textarea_field((string)$value);
            } else {
                $out[$column] = sanitize_text_field((string)$value);
            }
        }
        return $out;
    }

    private static function wp_user_for_email($email) {
        $existing = get_user_by('email', $email);
        if ($existing) { return $existing->ID; }
        $parts = explode('@', $email);
        $prefix = sanitize_user($parts[0], true);
        $login = $prefix ?: 'employee';
        if (username_exists($login)) { $login .= '-' . wp_generate_password(5, false, false); }
        $id = wp_insert_user(array(
            'user_login' => $login, 'user_email' => $email, 'display_name' => $email,
            'user_pass' => wp_generate_password(32, true, true), 'role' => 'subscriber',
        ));
        if (is_wp_error($id)) { return $id; }

        return $id;
    }

    private static function create_record_internal($resource, $input) {
        global $wpdb;
        $data = self::sanitize_record($resource, $input);
        if (is_wp_error($data)) { return $data; }
        if ($resource === 'users') {
            if (empty($data['name']) || empty($data['email']) || empty($data['user_type'])) { return new WP_Error('required_fields', 'Name, email and user type are required.', array('status'=>400)); }
            $wp_user_id = self::wp_user_for_email($data['email']);
            if (is_wp_error($wp_user_id)) { return $wp_user_id; }
            $data['wp_user_id'] = (int)$wp_user_id;
        }
        $table = self::table($resource);
        $data['created_at'] = current_time('mysql', true);
        if ($wpdb->insert($table, $data) === false) {
            return new WP_Error('database_insert_failed', $wpdb->last_error ?: 'Could not save the record.', array('status'=>400));
        }
        $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $table WHERE id = %d", $wpdb->insert_id), ARRAY_A);
        if ($resource === 'users') {
            $wp_user = get_user_by('id', $data['wp_user_id']);
            if ($wp_user && $wp_user->user_email === $data['email'] && $wp_user->display_name !== $data['name']) {
                wp_update_user(array('ID'=>$wp_user->ID, 'display_name'=>$data['name']));
            }
        }
        return self::format_row($resource, $row);
    }

    public static function create_record($request) {
        $app_user = self::current_app_user();
        if (is_wp_error($app_user)) return $app_user;
        $resource = $request['table'];
        if (!self::is_app_admin($app_user) && ($resource !== 'attendance' || (int)$request->get_param('user_id') !== (int)$app_user['id'])) return new WP_Error('forbidden', 'Access denied.', array('status'=>403));
        if (!isset(self::field_map()[$resource])) { return new WP_Error('invalid_table', 'Unknown record type.', array('status'=>404)); }
        return rest_ensure_response(self::create_record_internal($resource, $request->get_json_params()));
    }

    public static function update_record($request) {
        global $wpdb;
        $app_user = self::current_app_user();
        if (is_wp_error($app_user)) { return $app_user; }
        $resource = $request['table'];
        if (!isset(self::field_map()[$resource])) { return new WP_Error('invalid_table', 'Unknown record type.', array('status'=>404)); }
        $id = (int)$request['id'];
        if ($resource === 'attendance' && !self::is_app_admin($app_user)) {
            $owner = $wpdb->get_var($wpdb->prepare('SELECT user_id FROM ' . self::table('attendance') . ' WHERE id = %d', $id));
            if ((int)$owner !== (int)$app_user['id']) { return new WP_Error('forbidden', 'You can update only your own attendance.', array('status'=>403)); }
        } else {
            $admin = self::require_admin($app_user);
            if (is_wp_error($admin)) { return $admin; }
        }
        $data = self::sanitize_record($resource, $request->get_json_params());
        if (is_wp_error($data)) { return $data; }
        if ($resource === 'attendance' && !self::is_app_admin($app_user)) {
            $data = array_intersect_key($data, array_flip(array('time_out','early_reason','latitude_out','longitude_out','address_out')));
        }
        if (!$data) { return new WP_Error('empty_record', 'No valid fields were supplied.', array('status'=>400)); }
        if ($resource === 'users' && isset($data['email'])) {
            $existing = $wpdb->get_var($wpdb->prepare('SELECT id FROM ' . self::table('users') . ' WHERE email = %s AND id <> %d', $data['email'], $id));
            if ($existing) { return new WP_Error('duplicate_email', 'That email is already in use.', array('status'=>409)); }
        }
        $table = self::table($resource);
        $updated = $wpdb->update($table, $data, array('id'=>$id));
        if ($updated === false) { return new WP_Error('database_update_failed', $wpdb->last_error ?: 'Could not update the record.', array('status'=>400)); }
        if ($resource === 'users' && isset($data['name'])) {
            $wp_user_id = $wpdb->get_var($wpdb->prepare("SELECT wp_user_id FROM $table WHERE id = %d", $id));
            if ($wp_user_id) { wp_update_user(array('ID'=>(int)$wp_user_id, 'display_name'=>$data['name'])); }
        }
        $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $table WHERE id = %d", $id), ARRAY_A);
        return rest_ensure_response($row ? self::format_row($resource, $row) : null);
    }

    public static function delete_record($request) {
        global $wpdb;
        $app_user = self::current_app_user();
        if (is_wp_error($app_user)) { return $app_user; }
        $resource = $request['table'];
        if (!isset(self::field_map()[$resource])) { return new WP_Error('invalid_table', 'Unknown record type.', array('status'=>404)); }
        $id = (int)$request['id'];
        $admin = self::require_admin($app_user);
        if (is_wp_error($admin)) return $admin;
        $deleted = $wpdb->delete(self::table($resource), array('id'=>$id), array('%d'));
        if ($deleted === false) { return new WP_Error('database_delete_failed', $wpdb->last_error ?: 'Could not delete the record.', array('status'=>400)); }
        return rest_ensure_response(array('success'=>true));
    }

    public static function save_setting($request) {
        global $wpdb;
        $app_user = self::current_app_user();
        $admin = self::require_admin($app_user);
        if (is_wp_error($admin)) { return $admin; }
        $key = sanitize_key($request['key']);
        $value = $request->get_param('value');
        if (!$key || !is_array($value)) { return new WP_Error('invalid_setting', 'Invalid setting.', array('status'=>400)); }
        $table = self::table('settings');
        $encoded = wp_json_encode($value);
        $existing = $wpdb->get_var($wpdb->prepare("SELECT id FROM $table WHERE setting_key = %s", $key));
        if ($existing) {
            $ok = $wpdb->update($table, array('setting_value'=>$encoded, 'updated_at'=>current_time('mysql', true)), array('id'=>(int)$existing));
        } else {
            $ok = $wpdb->insert($table, array('setting_key'=>$key, 'setting_value'=>$encoded, 'updated_at'=>current_time('mysql', true)));
        }
        if ($ok === false) { return new WP_Error('database_update_failed', $wpdb->last_error ?: 'Could not save settings.', array('status'=>400)); }
        return rest_ensure_response(array('key'=>$key, 'value'=>$value));
    }
}

register_activation_hook(__FILE__, array('BizSkill_Attendance_Plugin', 'activate'));
BizSkill_Attendance_Plugin::boot();
