<?php
/**
 * Plugin Name: Attendance
 * Description: Employee attendance, leave and reporting using this WordPress site's SQL database.
 * Version: 2.2.18
 * Author: BizSkill
 * Requires at least: 6.2
 * Requires PHP: 7.4
 * License: GPL-2.0-or-later
 */
if (!defined('ABSPATH')) { exit; }

require_once __DIR__.'/payroll-api.php';
final class BizSkill_Attendance_Plugin {
    use BSA_Payroll_API;
    const SCHEMA_VERSION = '2.2.0';
    const API_NAMESPACE = 'bizskill-attendance/v1';
    const PAGE_OPTION = 'cz_attendance_page_id';

    private static function ist_zone() { return new DateTimeZone('Asia/Kolkata'); }
    private static function ist_now() { return new DateTimeImmutable('now', self::ist_zone()); }

    private static function table($name) {
        global $wpdb;
        return $wpdb->prefix . 'bizskill_attendance_' . $name;
    }

    public static function boot() {
        add_filter('rest_request_before_callbacks',[__CLASS__,'payroll_guard'],10,3);
        add_filter('rest_request_after_callbacks',[__CLASS__,'payroll_unlock'],10,3);
        add_action('admin_post_bsa_excel_download', array(__CLASS__, 'excel_download'));
        add_action('plugins_loaded', array(__CLASS__, 'maybe_install_schema'));
        add_action('init', array(__CLASS__, 'register_shortcode'));
        add_action('init', array(__CLASS__, 'update_launcher_page'), 20);
        add_action('admin_post_bsa_google_settings', array(__CLASS__, 'google_admin_save'));
        foreach (array('bsa_google_start'=>'google_start','bsa_google_callback'=>'google_callback') as $action=>$method) { add_action('admin_post_'.$action,array(__CLASS__,$method)); add_action('admin_post_nopriv_'.$action,array(__CLASS__,$method)); }
        add_action('admin_menu', array(__CLASS__, 'menu'));
        add_action('wp_ajax_bizskill_attendance_nonce', array(__CLASS__, 'refresh_nonce'));
        add_action('wp_ajax_nopriv_bizskill_attendance_nonce', array(__CLASS__, 'refresh_nonce'));
        add_action('rest_api_init', array(__CLASS__, 'register_routes'));
        add_action('template_redirect', array(__CLASS__, 'serve_app'), 0);
    }

    public static function excel_download() {
        $user=self::current_app_user();
        if (is_wp_error($user) || !self::is_app_admin($user)) wp_die('Forbidden', '', array('response'=>403));
        check_admin_referer('bsa_excel_download');
        $name=sanitize_file_name(wp_unslash($_POST['filename'] ?? 'Attendance.xlsx'));
        $payload=wp_unslash($_POST['payload'] ?? '');
        if (!is_string($payload) || strlen($payload)>16000000) wp_die('Invalid export', '', array('response'=>400));
        $bytes=base64_decode($payload,true);
        if (!$bytes || substr($bytes,0,4)!=="PK\x03\x04" || !preg_match('/\.xlsx$/i',$name)) wp_die('Invalid Excel file', '', array('response'=>400));
        while (ob_get_level()) { if (!ob_end_clean()) break; }
        nocache_headers();
        header('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        header('Content-Disposition: attachment; filename="'.$name.'"');
        header('Content-Length: '.strlen($bytes));
        echo $bytes;
        exit;
    }

    public static function activate() {
        self::migrate_verified_active_punches();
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
            self::migrate_verified_active_punches();
            self::install_schema();
            // Remove only this plugin's obsolete Supabase connection setting. Existing site content and users remain untouched.
            delete_option('cz_attendance_connection');
        }
    }

    private static function migrate_verified_active_punches() {
        global $wpdb;
        if (get_option('bizskill_attendance_schema_version') !== '2.1.15') return;
        $old=wp_timezone(); $ist=self::ist_zone();
        $a=self::table('attendance'); $b=self::table('breaks');
        $now=self::ist_now();
        if ($old->getOffset($now)===$ist->getOffset($now)) return;
        $rows=$wpdb->get_results($wpdb->prepare("SELECT * FROM $a WHERE time_in IS NOT NULL AND time_out IS NULL AND date >= %s",$now->modify('-1 day')->format('Y-m-d')),ARRAY_A);
        foreach ($rows?:array() as $row) {
            $start=new DateTimeImmutable($row['date'].' '.$row['time_in'],$old);
            $created=new DateTimeImmutable($row['created_at'],new DateTimeZone('UTC'));
            if (abs($start->getTimestamp()-$created->getTimestamp())>5) continue;
            $start=$start->setTimezone($ist); $date=$start->format('Y-m-d');
            if ($date!==$now->format('Y-m-d')) continue;
            if ($wpdb->get_var($wpdb->prepare("SELECT id FROM $a WHERE user_id=%d AND date=%s AND id<>%d",$row['user_id'],$date,$row['id']))) continue;
            $breaks=$wpdb->get_results($wpdb->prepare("SELECT * FROM $b WHERE attendance_id=%d",$row['id']),ARRAY_A);
            $wpdb->query('START TRANSACTION');
            $ok=$wpdb->update($a,array('date'=>$date,'time_in'=>$start->format('H:i:s')),array('id'=>$row['id']));
            foreach ($breaks?:array() as $br) {
                if ($ok===false) break;
                $out=(new DateTimeImmutable($br['break_out'],$old))->setTimezone($ist)->format('Y-m-d H:i:s');
                $in=$br['break_in']?(new DateTimeImmutable($br['break_in'],$old))->setTimezone($ist)->format('Y-m-d H:i:s'):null;
                $ok=$wpdb->update($b,array('break_out'=>$out,'break_in'=>$in),array('id'=>$br['id']));
            }
            $wpdb->query($ok===false?'ROLLBACK':'COMMIT');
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
        $payroll = self::table('payroll');
        dbDelta("CREATE TABLE $payroll (
            user_id bigint(20) unsigned NOT NULL,
            ledger longtext NOT NULL,
            PRIMARY KEY  (user_id)
        ) $charset;");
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
            weekly_off_history longtext NULL,
            cl_history longtext NULL,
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
            rejection_remarks text NULL,
            attachment longtext NULL,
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
        $breaks = self::table('breaks');
        dbDelta("CREATE TABLE $breaks (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            attendance_id bigint(20) unsigned NOT NULL,
            user_id bigint(20) unsigned NOT NULL,
            break_out datetime NOT NULL,
            break_in datetime NULL,
            remarks text NULL,
            latitude_out decimal(10,7) NULL,
            longitude_out decimal(10,7) NULL,
            latitude_in decimal(10,7) NULL,
            longitude_in decimal(10,7) NULL,
            created_at datetime NOT NULL,
            PRIMARY KEY  (id),
            KEY attendance_id (attendance_id),
            KEY user_id (user_id)
        ) $charset;");
        dbDelta("CREATE TABLE $leaves (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            user_id bigint(20) unsigned NOT NULL,
            start_date date NOT NULL,
            end_date date NOT NULL,
            type varchar(100) NOT NULL,
            reason text NULL,
            rejection_remarks text NULL,
            attachment longtext NULL,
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
        if (!$wpdb->get_var("SHOW COLUMNS FROM `$leaves` LIKE 'rejection_remarks'")) {
            $wpdb->query("ALTER TABLE `$leaves` ADD COLUMN rejection_remarks text NULL");
        }
        if ($wpdb->get_var("SHOW COLUMNS FROM `$payroll` LIKE 'ledger'") && $wpdb->get_var("SHOW COLUMNS FROM `$leaves` LIKE 'attachment'") && $wpdb->get_var("SHOW COLUMNS FROM `$leaves` LIKE 'rejection_remarks'") && $wpdb->get_var("SHOW COLUMNS FROM `$breaks` LIKE 'break_in'") && $wpdb->get_var("SHOW COLUMNS FROM `$breaks` LIKE 'remarks'")) {
            update_option('bizskill_attendance_schema_version', self::SCHEMA_VERSION, false);
        }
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
        self::google_admin_form();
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
        global $wpdb;
        $logo_setting = json_decode((string)$wpdb->get_var($wpdb->prepare("SELECT setting_value FROM " . self::table('settings') . " WHERE setting_key = %s", 'company_logo')), true);
        $config = array(
            'customPalette' => get_option('bsa_custom_palette', null),
            'colorTheme' => (string)get_option('bsa_color_theme', '9'),
            'companyLogo' => $logo_setting['image'] ?? '',
            'restUrl' => esc_url_raw(rest_url(self::API_NAMESPACE . '/')),
            'nonce' => wp_create_nonce('wp_rest'),
            'excelUrl' => admin_url('admin-post.php'),
            'excelNonce' => wp_create_nonce('bsa_excel_download'),
            'nonceUrl' => admin_url('admin-ajax.php?action=bizskill_attendance_nonce'),
            'appUrl' => self::app_url(),
            'googleUrl' => admin_url('admin-post.php?action=bsa_google_start'),
            'googleRedirect' => self::google_redirect(),
            'googleConfigured' => (bool)get_option('bsa_google_client_id') && (bool)get_option('bsa_google_secret'),
            'passwordResetUrl' => wp_lostpassword_url(self::app_url()),
        );
        echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Attendance</title><link rel="stylesheet" href="' . esc_url(plugins_url('assets/app.css', __FILE__)) . '?ver=2.2.18"></head><body><div id="root"></div><script>window.CZ_ATTENDANCE_CONFIG=' . wp_json_encode($config, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . ';document.documentElement.dataset.bsaTheme=window.CZ_ATTENDANCE_CONFIG.colorTheme;</script><script>(function(){var labels=["View and manage attendance for a specific day","View, manage, and mark attendance for users","Manage user leave requests and records","View monthly attendance summaries and calculate salaries"];function clean(){document.querySelectorAll("#root nav a span.gradient-text").forEach(function(p){if(p.textContent.trim()==="Attendance")p.style.display="none";});document.querySelectorAll("#root p").forEach(function(p){if(labels.indexOf(p.textContent.trim())!==-1)p.style.display="none";});}new MutationObserver(clean).observe(document.getElementById("root"),{childList:true,subtree:true});})();</script><script src="' . esc_url(plugins_url('assets/busy.js', __FILE__)) . '?ver=2.2.0"></script><script src="' . esc_url(plugins_url('assets/palette.js', __FILE__)) . '?ver=2.2.0"></script><script type="module" src="' . esc_url(plugins_url('assets/app.js', __FILE__)) . '?ver=2.2.16"></script><script defer src="' . esc_url(plugins_url('assets/leave-requests.js', __FILE__)) . '?ver=2.2.0"></script><link rel="stylesheet" href="' . esc_url(plugins_url('assets/payroll.css', __FILE__)) . '?ver=2.2.18"><script defer src="' . esc_url(plugins_url('assets/payroll.js', __FILE__)) . '?ver=2.2.16"></script></body></html>';
        exit;
    }


    private static function google_redirect() { return admin_url('admin-post.php?action=bsa_google_callback'); }
    private static function google_save($id,$secret) {
        $id=trim((string)$id); $secret=trim((string)$secret);
        if (!preg_match('/^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/D',$id) || ($secret!=='' && !preg_match('/^[a-zA-Z0-9_-]{10,256}$/D',$secret)) || ($secret==='' && (!get_option('bsa_google_secret') || $id!==get_option('bsa_google_client_id')))) return new WP_Error('invalid_google','Enter valid Google OAuth client credentials.',array('status'=>400));
        update_option('bsa_google_client_id',$id,false); if ($secret!=='') update_option('bsa_google_secret',$secret,false); return true;
    }
    public static function google_admin_save() {
        if (!current_user_can('manage_options')) wp_die('Forbidden',403);
        check_admin_referer('bsa_google_settings');
        $r=self::google_save(wp_unslash($_POST['client_id']??''),wp_unslash($_POST['client_secret']??''));
        if (is_wp_error($r)) wp_die(esc_html($r->get_error_message()));
        wp_safe_redirect(admin_url('admin.php?page=bizskill-attendance&google_saved=1')); exit;
    }
    private static function google_admin_form() {
        echo '<h2>Google Login Settings</h2><p>Authorized redirect URI: <code>'.esc_html(self::google_redirect()).'</code></p><form method="post" action="'.esc_url(admin_url('admin-post.php')).'"><input type="hidden" name="action" value="bsa_google_settings">';
        wp_nonce_field('bsa_google_settings');
        echo '<p><label>Google Client ID <input class="regular-text" name="client_id" value="'.esc_attr(get_option('bsa_google_client_id','')).'" required></label></p><p><label>Google Client Secret <input type="password" name="client_secret" autocomplete="new-password" placeholder="Leave blank to retain saved secret"></label></p>'; submit_button('Save Google Settings'); echo '</form>';
    }
    private static function google_fail($message) { nocache_headers(); wp_die(esc_html($message), 'Attendance Google Login', array('response'=>403,'link_url'=>self::app_url(),'link_text'=>'Back to Attendance')); }
    public static function google_start() {
        nocache_headers(); $id=get_option('bsa_google_client_id'); if (!$id || !get_option('bsa_google_secret')) self::google_fail('Google login is not configured. Contact your administrator.');
        if (!is_ssl()) self::google_fail('Google login requires HTTPS.');
        $state=bin2hex(random_bytes(32)); $verifier=bin2hex(random_bytes(32));
        set_transient('bsa_oauth_'.hash('sha256',$state),$verifier,600);
        setcookie('bsa_oauth_state',$state,array('expires'=>time()+600,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax'));
        $challenge=rtrim(strtr(base64_encode(hash('sha256',$verifier,true)),'+/','-_'),'=');
        wp_redirect('https://accounts.google.com/o/oauth2/v2/auth?'.http_build_query(array('client_id'=>$id,'redirect_uri'=>self::google_redirect(),'response_type'=>'code','scope'=>'openid email','state'=>$state,'code_challenge'=>$challenge,'code_challenge_method'=>'S256','prompt'=>'select_account'),'','&',PHP_QUERY_RFC3986)); exit;
    }
    public static function google_callback() {
        nocache_headers(); $state=$_GET['state']??''; $cookie=$_COOKIE['bsa_oauth_state']??'';
        if (!is_string($state)||!is_string($cookie)||!preg_match('/^[a-f0-9]{64}$/D',$state)||!hash_equals($cookie,$state)) self::google_fail('Login session expired. Try again.');
        $k='bsa_oauth_'.hash('sha256',$state); $verifier=get_transient($k); delete_transient($k);
        setcookie('bsa_oauth_state','',array('expires'=>time()-3600,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax'));
        $code=$_GET['code']??''; if (!$verifier||!is_string($code)||!$code||isset($_GET['error'])) self::google_fail('Google sign-in cancelled or expired.');
        $response=wp_remote_post('https://oauth2.googleapis.com/token',array('timeout'=>15,'redirection'=>0,'body'=>array('code'=>$code,'client_id'=>get_option('bsa_google_client_id'),'client_secret'=>get_option('bsa_google_secret'),'redirect_uri'=>self::google_redirect(),'grant_type'=>'authorization_code','code_verifier'=>$verifier)));
        if (is_wp_error($response)||wp_remote_retrieve_response_code($response)!==200) self::google_fail('Google token exchange failed. Check OAuth settings.');
        $token=json_decode(wp_remote_retrieve_body($response),true); if (empty($token['access_token'])) self::google_fail('Google identity unavailable.');
        $response=wp_remote_get('https://openidconnect.googleapis.com/v1/userinfo',array('timeout'=>15,'redirection'=>0,'headers'=>array('Authorization'=>'Bearer '.$token['access_token'])));
        if (is_wp_error($response)||wp_remote_retrieve_response_code($response)!==200) self::google_fail('Google identity verification failed.');
        $info=json_decode(wp_remote_retrieve_body($response),true); if (($info['email_verified']??false)!==true||empty($info['sub'])||!is_email($info['email']??'')) self::google_fail('A verified Google email is required.');
        global $wpdb; $table=self::table('users');
        $email=strtolower(trim($info['email']));
        $profile=$wpdb->get_row($wpdb->prepare("SELECT * FROM $table WHERE email=%s",$email),ARRAY_A);
        if (!$profile||strtolower(trim((string)$profile['status']))!=='active') self::google_fail('Email not registered or inactive. Contact your administrator.');
        $user=get_user_by('email',$email);
        $previous_id=(int)$profile['wp_user_id'];
        if (!$user || $previous_id !== (int)$user->ID) {
            // Repair only missing accounts, never take over a live account with a different email.
            if ($previous_id && get_user_by('id',$previous_id)) self::google_fail('Attendance account is linked to another existing WordPress account. Contact your administrator.');
            if (!$user) {
                $id=self::wp_user_for_email($email);
                if (is_wp_error($id)) self::google_fail('Unable to create login account. Contact your administrator.');
                $user=get_user_by('id',$id);
            }
            if (!$user) self::google_fail('Unable to load login account.');
            if (user_can($user,'manage_options') && $profile['user_type'] !== 'Admin') self::google_fail('Attendance account role does not match. Contact your administrator.');
            $bound=get_user_meta($user->ID,'bsa_google_sub',true);
            if ($bound && !hash_equals((string)$bound,(string)$info['sub'])) self::google_fail('Google account does not match the linked identity.');
            $other=$wpdb->get_var($wpdb->prepare("SELECT id FROM $table WHERE wp_user_id=%d AND id<>%d",$user->ID,$profile['id']));
            if ($other) self::google_fail('WordPress account is already linked to another Attendance user.');
            $linked=$wpdb->query($wpdb->prepare("UPDATE $table SET wp_user_id=%d WHERE id=%d AND COALESCE(wp_user_id,0)=%d AND status=%s AND email=%s",$user->ID,$profile['id'],$previous_id,$profile['status'],$email));
            if ($linked !== 1) self::google_fail('Unable to link Attendance account. Contact your administrator.');
        }
        if (user_can($user,'manage_options') && $profile['user_type'] !== 'Admin') self::google_fail('Attendance account role does not match. Contact your administrator.');
        $bound=get_user_meta($user->ID,'bsa_google_sub',true); if ($bound && !hash_equals((string)$bound,(string)$info['sub'])) self::google_fail('Google account does not match the linked identity.');
        if (!$bound) update_user_meta($user->ID,'bsa_google_sub',(string)$info['sub']);
        wp_set_current_user($user->ID); wp_set_auth_cookie($user->ID,false,true); do_action('wp_login',$user->user_login,$user); wp_safe_redirect(self::app_url()); exit;
    }

    public static function refresh_nonce() {
        nocache_headers();
        wp_send_json_success(array('nonce'=>wp_create_nonce('wp_rest'), 'authenticated'=>is_user_logged_in()));
    }

    public static function register_routes() {
        register_rest_route(self::API_NAMESPACE,'/payroll',['methods'=>'POST','callback'=>[__CLASS__,'payroll'],'permission_callback'=>[__CLASS__,'logged_in']]);
        register_rest_route(self::API_NAMESPACE,'/payroll-sheet',['methods'=>'GET','callback'=>[__CLASS__,'payroll_sheet'],'permission_callback'=>[__CLASS__,'logged_in']]);
        register_rest_route(self::API_NAMESPACE, '/punch', array('methods'=>'POST','callback'=>array(__CLASS__,'punch'),'permission_callback'=>array(__CLASS__,'logged_in')));
        register_rest_route(self::API_NAMESPACE, '/break-correction', array('methods'=>'POST','callback'=>array(__CLASS__,'break_correction'),'permission_callback'=>array(__CLASS__,'logged_in')));
        register_rest_route(self::API_NAMESPACE, '/leave-requests', array('methods'=>'GET','callback'=>array(__CLASS__,'leave_requests'),'permission_callback'=>array(__CLASS__,'logged_in')));
        register_rest_route(self::API_NAMESPACE, '/leave-requests', array('methods'=>'POST','callback'=>array(__CLASS__,'submit_leave'),'permission_callback'=>array(__CLASS__,'logged_in')));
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

    private static function attendance_thresholds() {
        global $wpdb; $settings=self::table('settings');
        return json_decode((string)$wpdb->get_var("SELECT setting_value FROM $settings WHERE setting_key='thresholds'"),true) ?: array();
    }
    private static function remark_validation($row, $user, $threshold) {
        foreach (array(array('time_in','in_time','late_reason','late','Late Punch In'),array('time_out','out_time','early_reason','early','Early Punch Out')) as $rule) {
            list($actual,$scheduled,$reason,$key,$label)=$rule;
            if (empty($row[$actual]) || empty($user[$scheduled])) continue;
            $a=strtotime('1970-01-01 '.$row[$actual].' UTC'); $b=strtotime('1970-01-01 '.$user[$scheduled].' UTC');
            if ($a===false || $b===false) return new WP_Error('invalid_time','Enter valid attendance times.',array('status'=>400));
            $difference=$key==='late'?$a-$b:$b-$a;
            if ($difference>60*max(0,(int)($threshold[$key]??15)) && trim((string)($row[$reason]??''))==='') return new WP_Error('required_remark','Remarks required for '.$label.'.',array('status'=>400));
        }
        return true;
    }
    private static function validate_admin_attendance($row) {
        global $wpdb; $users=self::table('users');
        $user=$wpdb->get_row($wpdb->prepare("SELECT * FROM $users WHERE id=%d",(int)($row['user_id']??0)),ARRAY_A);
        if (!$user) return new WP_Error('invalid_user','Select a valid user.',array('status'=>400));
        return self::remark_validation($row,$user,self::attendance_thresholds());
    }
    private static function punch_error($message) { return new WP_Error('attendance_action', $message, array('status'=>409)); }
    public static function punch($request) {
        global $wpdb;
        $u=self::current_app_user(); if(is_wp_error($u)) return $u;
        $hr_punch = $request->get_param('target_user_id') !== null;
        if ($hr_punch) {
            if ($u['userType'] !== 'HR') return new WP_Error('forbidden','Only HR can use HR Punch.',array('status'=>403));
            if (!in_array($request->get_param('action'),array('in','out'),true)) return self::punch_error('Only Punch In and Punch Out are allowed.');
            $target_id = (int)$request->get_param('target_user_id');
            $target = $wpdb->get_row($wpdb->prepare('SELECT * FROM '.self::table('users').' WHERE id=%d',$target_id),ARRAY_A);
            if (!$target || $target['user_type']==='Admin' || user_can((int)$target['wp_user_id'],'manage_options')) return new WP_Error('forbidden','HR cannot punch administrator attendance.',array('status'=>403));
            $u = self::format_row('users',$target);
        }
        $uid=(int)$u['id']; $a=self::table('attendance'); $b=self::table('breaks');
        $action=$request->get_param('action'); $lat=$request->get_param('latitude'); $lng=$request->get_param('longitude');
        if(!$hr_punch && (!is_numeric($lat)||!is_numeric($lng)||abs($lat)>90||abs($lng)>180)) return self::punch_error('Valid GPS location required.');
        if ($hr_punch) { $lat=null; $lng=null; }
        $lock='bsa_'.md5($a.$uid); if((int)$wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s,5)',$lock))!==1) return self::punch_error('Please retry.');
        try {
            $now=self::ist_now(); $date=$now->format('Y-m-d'); $time=$now->format('H:i:s'); $stamp=$now->format('Y-m-d H:i:s');
            $row=$wpdb->get_row($wpdb->prepare("SELECT * FROM $a WHERE user_id=%d AND date=%s",$uid,$date),ARRAY_A);
            $reason=sanitize_text_field((string)$request->get_param('reason'));
            if($action==='in') {
                if($row) return self::punch_error('Attendance already exists today.');
                $settings=self::table('settings'); $threshold=json_decode((string)$wpdb->get_var("SELECT setting_value FROM $settings WHERE setting_key='thresholds'"),true);
                $late=!empty($u['in_time']) && $now->getTimestamp()> (new DateTimeImmutable($date.' '.$u['in_time'],self::ist_zone()))->getTimestamp()+60*(int)($threshold['late']??15);
                if($late && trim($reason)==='') return self::punch_error('Remarks required for Late Punch In.');
                $ok=$wpdb->insert($a,array('user_id'=>$uid,'date'=>$date,'status'=>$late?'late':'present','time_in'=>$time,'late_reason'=>$reason,'address_in'=>$hr_punch?'HR Punch':null,'latitude_in'=>$lat,'longitude_in'=>$lng,'created_at'=>current_time('mysql',true)));
            } else {
                if(!$row||!$row['time_in']||$row['time_out']) return self::punch_error('No active attendance.');
                $id=(int)$row['id']; $open=$wpdb->get_row($wpdb->prepare("SELECT * FROM $b WHERE attendance_id=%d AND break_in IS NULL",$id),ARRAY_A);
                if($action==='break_out'&&!$open) $ok=$wpdb->insert($b,array('attendance_id'=>$id,'user_id'=>$uid,'break_out'=>$stamp,'latitude_out'=>$lat,'longitude_out'=>$lng,'created_at'=>current_time('mysql',true)));
                elseif($action==='break_in'&&$open) $ok=$wpdb->update($b,array('break_in'=>$stamp,'latitude_in'=>$lat,'longitude_in'=>$lng),array('id'=>$open['id']));
                elseif($action==='out'&&!$open) { $valid=self::remark_validation(array('time_out'=>$time,'early_reason'=>$reason),$u,self::attendance_thresholds()); if(is_wp_error($valid)) return $valid; $ok=$wpdb->update($a,array('time_out'=>$time,'early_reason'=>$reason,'address_out'=>$hr_punch?'HR Punch':null,'latitude_out'=>$lat,'longitude_out'=>$lng),array('id'=>$id)); }
                else return self::punch_error('Invalid action for current attendance status.');
            }
            if($ok===false) return self::punch_error('Could not save attendance.');
            return rest_ensure_response(array('success'=>true));
        } finally { $wpdb->get_var($wpdb->prepare('SELECT RELEASE_LOCK(%s)',$lock)); }
    }
    public static function break_correction($request) {
        global $wpdb; $u=self::current_app_user(); if(is_wp_error($u)) return $u; $admin=self::require_admin($u); if(is_wp_error($admin)) return $admin;
        $b=self::table('breaks'); $id=(int)$request->get_param('id'); $row=$wpdb->get_row($wpdb->prepare("SELECT * FROM $b WHERE id=%d",$id),ARRAY_A);
        $end=(string)$request->get_param('break_in'); $dt=DateTimeImmutable::createFromFormat('!Y-m-d H:i:s',$end,self::ist_zone());
        if(!$row||$row['break_in']||!$dt||$dt->format('Y-m-d H:i:s')!==$end||$end<$row['break_out']||$end>self::ist_now()->format('Y-m-d H:i:s')) return self::punch_error('Invalid break correction.');
        $a=self::table('attendance'); $att=$wpdb->get_row($wpdb->prepare("SELECT * FROM $a WHERE id=%d",$row['attendance_id']),ARRAY_A);
        if(!$att||($att['time_out']&&$end>$att['date'].' '.$att['time_out'])) return self::punch_error('Break exceeds attendance.');
        $ok=$wpdb->query($wpdb->prepare("UPDATE $b SET break_in=%s WHERE id=%d AND break_in IS NULL",$end,$id));
        return $ok===1?rest_ensure_response(array('success'=>true)):self::punch_error('Break already changed or could not save.');
    }
    public static function logged_in() { return is_user_logged_in(); }

    public static function login($request) {
        return new WP_Error('google_only','Continue with Google to sign in.',array('status'=>403));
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
        return user_can(wp_get_current_user(), 'manage_options') || ($app_user && in_array($app_user['userType'], array('Admin','HR'), true));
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

    private static function office_address($office, $lat, $lng) {
        if (empty($office['address']) || !isset($office['lat'], $office['lng'], $office['radius']) || !is_numeric($lat) || !is_numeric($lng) || abs((float)$lat)>90 || abs((float)$lng)>180) return '';
        $a = sin(deg2rad((float)$lat - $office['lat'])/2)**2 + cos(deg2rad((float)$lat))*cos(deg2rad($office['lat']))*sin(deg2rad((float)$lng - $office['lng'])/2)**2;
        return 6371000 * 2 * asin(sqrt(min(1,max(0,$a)))) <= $office['radius'] ? $office['address'] : '';
    }

    private static function geoapify_lookup($key, $lat, $lng) {
        $url = add_query_arg(array('lat'=>(float)$lat,'lon'=>(float)$lng,'format'=>'json','lang'=>'en','apiKey'=>$key), 'https://api.geoapify.com/v1/geocode/reverse');
        $response = wp_remote_get($url, array('timeout'=>5,'redirection'=>0));
        if (is_wp_error($response) || wp_remote_retrieve_response_code($response) !== 200) return new WP_Error('geoapify_failed','Geoapify request failed. Check API key, IP restrictions and quota.',array('status'=>400));
        $body = json_decode(wp_remote_retrieve_body($response), true);
        if (!is_array($body) || !isset($body['results'])) return new WP_Error('geoapify_failed','Unexpected Geoapify response.',array('status'=>400));
        return sanitize_text_field($body['results'][0]['formatted'] ?? '');
    }

    private static function resolve_address($lat, $lng) {
        $api = get_option('bsa_geoapify_key', '');
        if (!$api || !is_numeric($lat) || !is_numeric($lng) || abs((float)$lat)>90 || abs((float)$lng)>180) return '';
        $coords = sprintf('%.7F,%.7F', (float)$lat, (float)$lng);
        $key = 'bsa_geo9_' . md5($api . $coords);
        $cached = get_transient($key);
        if ($cached !== false) return $cached;
        $address = self::geoapify_lookup($api, $lat, $lng);
        if (is_wp_error($address)) $address = '';
        set_transient($key, $address, $address ? 30 * DAY_IN_SECONDS : 5 * MINUTE_IN_SECONDS);
        return $address;
    }

    // Open Location Code: 10 pair digits plus one grid digit (11 significant digits).
    private static function plus_code($lat, $lng) {
        if (!is_numeric($lat) || !is_numeric($lng) || abs((float)$lat)>90 || abs((float)$lng)>180) return '';
        $alphabet = '23456789CFGHJMPQRVWX';
        $y = min(89.999999, (float)$lat) + 90;
        $x = ((float)$lng == 180 ? -180 : (float)$lng) + 180;
        $code = '';
        foreach (array(20, 1, .05, .0025, .000125) as $step) {
            $a = min(19, (int)floor($y/$step)); $b = min(19, (int)floor($x/$step));
            $code .= $alphabet[$a].$alphabet[$b];
            $y -= $a*$step; $x -= $b*$step;
        }
        $row = max(0,min(4,(int)floor($y/.000025)));
        $col = max(0,min(3,(int)floor($x/.00003125)));
        return substr($code,0,8).'+'.substr($code,8).$alphabet[$row*4+$col];
    }

    // Presentation only: retain original geocoded address and coordinates in SQL.
    private static function short_address($address) {
        $parts = array_map('trim', explode(',', (string)$address));
        // Geoapify Indian formatted addresses end in city - PIN, state, country.
        if (count($parts) >= 2 && preg_match('/^(India|IN)$/i', end($parts))) {
            array_pop($parts);
            if (count($parts) >= 2) array_pop($parts); // state
            if (count($parts) >= 2) {
                $last = array_pop($parts); // city, optionally with PIN
                if (preg_match('/^\d{6}$/', $last) && count($parts) >= 2) array_pop($parts);
            }
        } else {
            // Older/custom addresses with an explicit city-PIN suffix.
            foreach ($parts as $i => $part) {
                if ($i > 0 && preg_match('/(?:\s[-–]\s*|\s)\d{6}$/u', $part)) {
                    $parts = array_slice($parts, 0, $i); break;
                }
            }
        }
        return implode(', ', array_filter($parts, 'strlen'));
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
        $now=self::ist_now(); $data['server_date']=$now->format('Y-m-d'); $data['server_time']=$now->format('H:i:s');
        $bt=self::table('breaks'); $where=$admin?'':$wpdb->prepare(' WHERE user_id=%d',$app_user['id']);
        $group=array(); foreach($wpdb->get_results("SELECT * FROM $bt $where ORDER BY break_out,id",ARRAY_A)?:array() as $br) $group[$br['attendance_id']][]=$br;
        foreach($data['attendance'] as &$rec) {
            $rec['breaks']=$group[$rec['id']]??array(); $seconds=0; $rec['active_break']=false;
            foreach($rec['breaks'] as &$br) { $br['duration_seconds']=$br['break_in']?max(0,(new DateTimeImmutable($br['break_in'],self::ist_zone()))->getTimestamp()-(new DateTimeImmutable($br['break_out'],self::ist_zone()))->getTimestamp()):null; $seconds+=$br['duration_seconds']??0; if(!$br['break_in']) $rec['active_break']=true; } unset($br);
            if($rec['date']===$data['server_date'] && $rec['timeIn'] && !$rec['timeOut']) { $rec['live_total_seconds']=max(0,$now->getTimestamp()-(new DateTimeImmutable($rec['date'].' '.$rec['timeIn'],self::ist_zone()))->getTimestamp()); $rec['live_break_seconds']=$seconds; foreach($rec['breaks'] as $br) if(!$br['break_in']) $rec['live_break_seconds']+=max(0,$now->getTimestamp()-(new DateTimeImmutable($br['break_out'],self::ist_zone()))->getTimestamp()); } $rec['break_seconds']=$seconds; $rec['total_seconds']=null; $rec['working_seconds']=null;
            if($rec['timeIn']&&$rec['timeOut']) { $rec['total_seconds']=max(0,(new DateTimeImmutable($rec['date'].' '.$rec['timeOut'],self::ist_zone()))->getTimestamp()-(new DateTimeImmutable($rec['date'].' '.$rec['timeIn'],self::ist_zone()))->getTimestamp()); if(!$rec['active_break']) $rec['working_seconds']=max(0,$rec['total_seconds']-$seconds); }
        } unset($rec);
        $office = $data['settings']['office_location'] ?? array();
        // Limit uncached lookups per request so historical records cannot stall the page.
        $budget = 3;
        foreach ($data['attendance'] as &$record) {
            foreach (array('in','out') as $side) {
                if (!isset($record['latitude_'.$side], $record['longitude_'.$side])) continue;
                $office_address = self::office_address($office, $record['latitude_'.$side], $record['longitude_'.$side]);
                if ($office_address !== '') {
                    $record['address_'.$side] = $office_address;
                    continue;
                }
                if ($budget <= 0 || !empty($record['address_'.$side])) continue;
                if (!get_option('bsa_geoapify_key', '')) continue;
                $budget--;
                $address = self::resolve_address($record['latitude_'.$side], $record['longitude_'.$side]);
                if ($address !== '') {
                    $record['address_'.$side] = $address;
                    $wpdb->update(self::table('attendance'), array('address_'.$side=>$address), array('id'=>(int)$record['id']));
                }
            }
        }
        unset($record);
        // Display-only fallback: do not persist codes as resolved street addresses.
        foreach ($data['attendance'] as &$record) {
            foreach (array('in','out') as $side) {
                if (!empty($record['address_'.$side]) || !isset($record['latitude_'.$side], $record['longitude_'.$side])) continue;
                $code = self::plus_code($record['latitude_'.$side], $record['longitude_'.$side]);
                if ($code !== '') $record['address_'.$side] = $code;
            }
        }
        unset($record);
        foreach ($data['attendance'] as &$record) {
            foreach (array('in','out') as $side) {
                $record['display_address_'.$side] = self::short_address($record['address_'.$side] ?? '');
            }
        }
        unset($record);
        foreach ($read('settings') as $setting) { $data['settings'][$setting['key']] = $setting['value']; }
        if (current_user_can('manage_options')) $data['settings']['google_login']=array('client_id'=>get_option('bsa_google_client_id',''),'configured'=>(bool)get_option('bsa_google_secret'));
        if ($admin) $data['settings']['geoapify'] = array('configured'=> (bool)get_option('bsa_geoapify_key', ''));
        return rest_ensure_response($data);
    }

    private static function field_map() {
        return array(
            'users' => array('name'=>'name','email'=>'email','phone'=>'phone','salary'=>'salary','department_id'=>'department_id','designation_id'=>'designation_id','joiningDate'=>'joining_date','weeklyOffHistory'=>'weekly_off_history','clHistory'=>'cl_history','address'=>'address','userType'=>'user_type','in_time'=>'in_time','out_time'=>'out_time','status'=>'status'),
            'attendance' => array('user_id'=>'user_id','date'=>'date','status'=>'status','timeIn'=>'time_in','timeOut'=>'time_out','lateReason'=>'late_reason','earlyReason'=>'early_reason','latitude_in'=>'latitude_in','longitude_in'=>'longitude_in','address_in'=>'address_in','latitude_out'=>'latitude_out','longitude_out'=>'longitude_out','address_out'=>'address_out'),
            'departments' => array('name'=>'name','description'=>'description'),
            'designations' => array('name'=>'name','level'=>'level'),
            'festivals' => array('name'=>'name','date'=>'date','type'=>'type'),
            'leaves' => array('type'=>'type','user_id'=>'user_id','startDate'=>'start_date','endDate'=>'end_date','reason'=>'reason','rejectionRemarks'=>'rejection_remarks','status'=>'status'),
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
        if ($resource === 'leaves') $out['hasDocument'] = !empty($row['attachment']);
        if ($resource === 'users') {
            $out['clHistory'] = json_decode($out['clHistory'] ?? '[]', true) ?: array();
            $out['weeklyOffHistory'] = json_decode($out['weeklyOffHistory'] ?? '[]', true) ?: array();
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
            if ($public === 'clHistory') {
                if (!is_array($value)) return new WP_Error('cl_history','Invalid CL history.',array('status'=>400));
                $history=array();
                foreach ($value as $entry) {
                    $date=$entry['date']??'';
                    if (!is_string($date)||!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$date)||!checkdate((int)substr($date,5,2),(int)substr($date,8,2),(int)substr($date,0,4))||isset($history[$date])) return new WP_Error('cl_history','Enter unique valid CL effective dates.',array('status'=>400));
                    $row=array('date'=>$date);
                    foreach(array('opening','credit','limit') as $key) { $n=$entry[$key]??null; if(!is_numeric($n)||$n<0||$n>366||floor((float)$n)!=(float)$n) return new WP_Error('cl_history','CL values must be whole numbers between 0 and 366.',array('status'=>400)); $row[$key]=(int)$n; }
                    $history[$date]=$row;
                }
                ksort($history); $out[$column]=wp_json_encode(array_values($history)); continue;
            }
            if ($public === 'weeklyOffHistory') {
                if (!is_array($value)) return new WP_Error('weekly_off','Invalid weekly off history.',array('status'=>400));
                $history=array();
                foreach ($value as $entry) {
                    $date=$entry['date']??''; $days=$entry['days']??null;
                    if (!is_string($date)||!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$date)||!checkdate((int)substr($date,5,2),(int)substr($date,8,2),(int)substr($date,0,4))||!is_array($days)||isset($history[$date])) return new WP_Error('weekly_off','Enter unique valid effective dates and weekly off days.',array('status'=>400));
                    foreach($days as $day) if(!is_int($day)||$day<0||$day>6) return new WP_Error('weekly_off','Invalid weekday.',array('status'=>400));
                    $history[$date]=array('date'=>$date,'days'=>array_values(array_unique($days)));
                }
                ksort($history); $out[$column]=wp_json_encode(array_values($history)); continue;
            }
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
            } elseif (in_array($public, array('address','address_in','address_out','description','reason','rejectionRemarks','lateReason','earlyReason'), true)) {
                $out[$column] = sanitize_textarea_field((string)$value);
            } else {
                $out[$column] = sanitize_text_field((string)$value);
            }
        }
        if ($resource === 'leaves' && isset($out['type']) && !in_array($out['type'],['CL','PL','UL'],true)) return self::punch_error('Unknown leave type.');
        return $out;
    }

    private static function requested_password($input) { return '';
    }

    private static function password_target_allowed($id) {
        $target = get_user_by('id', (int)$id);
        if (!$target) return new WP_Error('missing_account', 'No linked WordPress account was found.', array('status'=>400));
        if (current_user_can('edit_user', (int)$id)) return true;
        // Attendance admins may reset subscriber accounts, never privileged WordPress accounts.
        if (!is_super_admin((int)$id) && $target->roles === array('subscriber') && !user_can($target, 'edit_posts') && !user_can($target, 'manage_options') && !user_can($target, 'edit_users')) return true;
        return new WP_Error('password_forbidden', 'Only an authorized WordPress administrator can reset this account password.', array('status'=>403));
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
        if ($resource === 'leaves') { $data['type'] = $data['type'] ?? 'CL'; $data['status'] = 'pending'; $data['rejection_remarks'] = null; }
        if ($resource === 'leaves' && trim((string)($data['reason'] ?? '')) === '') return new WP_Error('required_reason','Please enter the leave reason.',array('status'=>400));
        if ($resource === 'users') {
            if (empty($data['name']) || empty($data['email']) || empty($data['user_type'])) { return new WP_Error('required_fields', 'Name, email and user type are required.', array('status'=>400)); }
            $password = self::requested_password($input);
            if (is_wp_error($password)) return $password;
            $existing_account = get_user_by('email', $data['email']);
            if ($password !== '' && $existing_account) {
                $allowed = self::password_target_allowed($existing_account->ID);
                if (is_wp_error($allowed)) return $allowed;
            }
            $wp_user_id = self::wp_user_for_email($data['email']);
            if (is_wp_error($wp_user_id)) { return $wp_user_id; }
            $data['wp_user_id'] = (int)$wp_user_id;
        }
        $table = self::table($resource);
        if ($resource==='attendance') { $valid=self::validate_admin_attendance($data); if(is_wp_error($valid)) return $valid; }
        if ($resource==='leaves' && ($data['status'] ?? '')==='rejected' && trim((string)($data['rejection_remarks'] ?? ''))==='') return new WP_Error('required_remarks','Enter rejection remarks.',array('status'=>400));
        $data['created_at'] = current_time('mysql', true);
        if ($wpdb->insert($table, $data) === false) {
            return new WP_Error('database_insert_failed', $wpdb->last_error ?: 'Could not save the record.', array('status'=>400));
        }
        $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $table WHERE id = %d", $wpdb->insert_id), ARRAY_A);
        if ($resource === 'users') {
            if ($password !== '') { wp_set_password($password, (int)$data['wp_user_id']); }
            $wp_user = get_user_by('id', $data['wp_user_id']);
            if ($wp_user && $wp_user->user_email === $data['email'] && $wp_user->display_name !== $data['name']) {
                wp_update_user(array('ID'=>$wp_user->ID, 'display_name'=>$data['name']));
            }
        }
        return self::format_row($resource, $row);
    }

    public static function leave_requests() {
        global $wpdb;
        $user = self::current_app_user();
        if (is_wp_error($user)) return $user;
        $admin = self::is_app_admin($user);
        $table = self::table('leaves');
        $users = self::table('users');
        $sql = "SELECT l.*, u.name AS employee_name FROM $table l LEFT JOIN $users u ON u.id=l.user_id";
        if (!$admin) $sql .= $wpdb->prepare(' WHERE l.user_id=%d', $user['id']);
        $rows = $wpdb->get_results($sql . ' ORDER BY l.id DESC', ARRAY_A);
        return rest_ensure_response(array('admin'=>$admin,'records'=>$rows ?: array(),'clUser'=>$admin?null:$user,'clFestivals'=>$admin?array():$wpdb->get_results('SELECT date FROM '.self::table('festivals'),ARRAY_A),'clPolicy'=>json_decode((string)$wpdb->get_var("SELECT setting_value FROM ".self::table('settings')." WHERE setting_key='cl_policy'"),true),'clDate'=>self::ist_now()->format('Y-m-d')));
    }

    public static function submit_leave($request) {
        global $wpdb;
        $user = self::current_app_user();
        if (is_wp_error($user)) return $user;
        $input = $request->get_json_params();
        if (!is_array($input)) return new WP_Error('invalid_leave','Invalid request.',array('status'=>400));
        $start = $input['startDate'] ?? ''; $end = $input['endDate'] ?? '';
        foreach (array($start,$end) as $date) {
            if (!is_string($date) || !preg_match('/^\d{4}-\d{2}-\d{2}$/D',$date) || !checkdate((int)substr($date,5,2),(int)substr($date,8,2),(int)substr($date,0,4))) return new WP_Error('invalid_date','Enter valid dates.',array('status'=>400));
        }
        if ($start < (new DateTimeImmutable('now', new DateTimeZone('Asia/Kolkata')))->format('Y-m-d')) return new WP_Error('past_date','Leave date must be today or later.',array('status'=>400));
        $reason = sanitize_textarea_field($input['reason'] ?? '');
        if (trim($reason) === '') return new WP_Error('required_reason','Please enter the leave reason.',array('status'=>400));
        if ($end < $start) return new WP_Error('invalid_leave','End date must not be before start date.',array('status'=>400));
        $table = self::table('leaves');
        if ($wpdb->get_var($wpdb->prepare("SELECT id FROM $table WHERE user_id=%d AND status IN ('pending','approved') AND start_date<=%s AND end_date>=%s",$user['id'],$end,$start))) return new WP_Error('overlap','A pending or approved leave already overlaps these dates.',array('status'=>409));
        $attachment = $input['attachment'] ?? '';
        if ($attachment !== '') {
            if (!is_string($attachment) || strlen($attachment)>2800000 || !preg_match('#^data:(image/(?:png|jpeg|webp)|application/pdf);base64,([A-Za-z0-9+/=]+)$#D',$attachment,$m)) return new WP_Error('invalid_attachment','Choose a PDF or image up to 2 MB.',array('status'=>400));
            $bytes = base64_decode($m[2],true);
            $info = $bytes !== false ? @getimagesizefromstring($bytes) : false;
            if ($bytes === false || strlen($bytes)>2097152 || ($m[1]==='application/pdf' ? substr($bytes,0,5)!=='%PDF-' : (!$info || $info['mime']!==$m[1]))) return new WP_Error('invalid_attachment','Invalid attachment.',array('status'=>400));
            $attachment = 'data:'.$m[1].';base64,'.base64_encode($bytes);
        }
        $ok = $wpdb->insert($table,array('user_id'=>(int)$user['id'],'start_date'=>$start,'end_date'=>$end,'type'=>in_array($input['type']??'',['PL','UL'],true)?$input['type']:'CL','reason'=>$reason,'status'=>'pending','attachment'=>$attachment,'created_at'=>current_time('mysql',true)));
        if (!$ok) return new WP_Error('save_failed','Could not save leave request.',array('status'=>500));
        return rest_ensure_response(array('id'=>(int)$wpdb->insert_id,'status'=>'pending'));
    }

    public static function create_record($request) {
        $app_user = self::current_app_user();
        if (is_wp_error($app_user)) return $app_user;
        $resource = $request['table'];
        if ($app_user['userType'] === 'HR') {
            if (!in_array($resource,array('users','leaves','designations','festivals'),true)) return new WP_Error('forbidden','HR cannot modify this record.',array('status'=>403));
            if ($resource === 'users') {
                $input = $request->get_json_params() ?: array();
                if (($input['userType'] ?? '') === 'Admin') return new WP_Error('forbidden','HR cannot manage administrators.',array('status'=>403));
                $target = get_user_by('email',$input['email'] ?? ''); if ($target && user_can($target,'manage_options')) return new WP_Error('forbidden','HR cannot manage administrators.',array('status'=>403));
            }
        }

        if ($resource==='attendance' && !self::is_app_admin($app_user)) return self::punch_error('Use attendance punch actions.');
        if (!self::is_app_admin($app_user) && ($resource !== 'attendance' || (int)$request->get_param('user_id') !== (int)$app_user['id'])) return new WP_Error('forbidden', 'Access denied.', array('status'=>403));
        if (!isset(self::field_map()[$resource])) { return new WP_Error('invalid_table', 'Unknown record type.', array('status'=>404)); }
        return rest_ensure_response(self::create_record_internal($resource, $request->get_json_params()));
    }

    public static function update_record($request) {
        global $wpdb;
        $app_user = self::current_app_user();
        if (is_wp_error($app_user)) { return $app_user; }
        $resource = $request['table'];
        if ($app_user['userType'] === 'HR') {
            if (!in_array($resource,array('users','leaves','designations','festivals'),true)) return new WP_Error('forbidden','HR cannot modify this record.',array('status'=>403));
            if ($resource === 'users') {
                $input = $request->get_json_params() ?: array();
                if (($input['userType'] ?? '') === 'Admin') return new WP_Error('forbidden','HR cannot manage administrators.',array('status'=>403));
                global $wpdb; $target = $wpdb->get_row($wpdb->prepare('SELECT user_type,wp_user_id FROM '.self::table('users').' WHERE id=%d',(int)$request['id']),ARRAY_A);
                if ($target && ($target['user_type']==='Admin' || user_can((int)$target['wp_user_id'],'manage_options'))) return new WP_Error('forbidden','HR cannot manage administrators.',array('status'=>403));
            }
            if ($resource === 'leaves') {
                $input = $request->get_json_params() ?: array();
                if (array_diff(array_keys($input),array('status','rejectionRemarks')) || !in_array($input['status'] ?? '', array('approved','rejected'), true)) return new WP_Error('forbidden','HR may update only leave status.',array('status'=>403));
            }
        }

        if (!isset(self::field_map()[$resource])) { return new WP_Error('invalid_table', 'Unknown record type.', array('status'=>404)); }
        $id = (int)$request['id'];
        if ($resource === 'attendance' && !self::is_app_admin($app_user)) return self::punch_error('Use attendance punch actions.');
        if ($resource === 'attendance' && !self::is_app_admin($app_user)) {
            $owner = $wpdb->get_var($wpdb->prepare('SELECT user_id FROM ' . self::table('attendance') . ' WHERE id = %d', $id));
            if ((int)$owner !== (int)$app_user['id']) { return new WP_Error('forbidden', 'You can update only your own attendance.', array('status'=>403)); }
        } else {
            $admin = self::require_admin($app_user);
            if (is_wp_error($admin)) { return $admin; }
        }
        $data = self::sanitize_record($resource, $request->get_json_params());
        if (is_wp_error($data)) { return $data; }
        if ($resource === 'leaves' && array_key_exists('reason',$data) && trim((string)$data['reason']) === '') return new WP_Error('required_reason','Please enter the leave reason.',array('status'=>400));
        if ($resource === 'attendance' && !self::is_app_admin($app_user)) {
            $data = array_intersect_key($data, array_flip(array('time_out','early_reason','latitude_out','longitude_out','address_out')));
        }
        if (!$data) { return new WP_Error('empty_record', 'No valid fields were supplied.', array('status'=>400)); }
        if ($resource === 'users' && isset($data['email'])) {
            $existing = $wpdb->get_var($wpdb->prepare('SELECT id FROM ' . self::table('users') . ' WHERE email = %s AND id <> %d', $data['email'], $id));
            if ($existing) { return new WP_Error('duplicate_email', 'That email is already in use.', array('status'=>409)); }
        }
        $table = self::table($resource);
        if ($resource==='attendance') { $previous=$wpdb->get_row($wpdb->prepare("SELECT * FROM $table WHERE id=%d",$id),ARRAY_A); if(!$previous) return new WP_Error('not_found','Attendance not found.',array('status'=>404)); $valid=self::validate_admin_attendance(array_merge($previous,$data)); if(is_wp_error($valid)) return $valid; }
        $password = '';
        if ($resource === 'users') {
            $password = self::requested_password($request->get_json_params());
            if (is_wp_error($password)) return $password;
            if ($password !== '') {
                $password_user_id = $wpdb->get_var($wpdb->prepare("SELECT wp_user_id FROM $table WHERE id = %d", $id));
                $allowed = self::password_target_allowed($password_user_id);
                if (is_wp_error($allowed)) return $allowed;
            }
        }
        $old_link=0;
        if ($resource === 'users' && isset($data['email'])) {
            $previous=$wpdb->get_row($wpdb->prepare("SELECT * FROM $table WHERE id=%d",$id),ARRAY_A);
            if (!$previous) return new WP_Error('not_found','User not found.',array('status'=>404));
            if (!is_email($data['email'])) return new WP_Error('invalid_email','Enter a valid email.',array('status'=>400));
            if (strcasecmp($previous['email'],$data['email'])!==0 || !($old_account=get_user_by('id',(int)$previous['wp_user_id'])) || strcasecmp($old_account->user_email,$data['email'])!==0) {
                $old_link=(int)$previous['wp_user_id'];
                if ($old_link && user_can($old_link,'manage_options')) return new WP_Error('protected_account','Change WordPress administrator emails in WordPress first.',array('status'=>403));
                $target=get_user_by('email',$data['email']);
                if ($target && (int)$target->ID!==$old_link) {
                    return new WP_Error('existing_wp_email','This email belongs to an existing WordPress account. Ask a WordPress administrator to resolve the account link.',array('status'=>409));
                }
                $new_id=self::wp_user_for_email($data['email']);
                if (is_wp_error($new_id)) return $new_id;
                if (user_can($new_id,'manage_options')) return new WP_Error('protected_account','Cannot link a WordPress administrator account.',array('status'=>403));
                $other=$wpdb->get_var($wpdb->prepare("SELECT id FROM $table WHERE wp_user_id=%d AND id<>%d",$new_id,$id));
                if ($other) return new WP_Error('duplicate_account','Account already assigned.',array('status'=>409));
                $data['wp_user_id']=(int)$new_id;
                if ($password !== '') $password_user_id=(int)$new_id;
            }
        }
        if ($resource === 'leaves' && isset($data['status'])) {
            if (!in_array($data['status'],array('pending','approved','rejected'),true)) return new WP_Error('invalid_status','Invalid leave status.',array('status'=>400));
            if ($data['status']==='rejected' && trim((string)($data['rejection_remarks'] ?? ''))==='') return new WP_Error('required_remarks','Enter rejection remarks.',array('status'=>400));
            if ($data['status']!=='rejected') $data['rejection_remarks']=null;
        }
        $where=array('id'=>$id);
        if ($resource==='leaves' && $app_user['userType']==='HR') $where['status']='pending';
        $updated = $wpdb->update($table, $data, $where);
        if ($resource==='leaves' && $app_user['userType']==='HR' && $updated===0) return new WP_Error('leave_locked','Only pending leave requests can be updated by HR.',array('status'=>409));
        if ($updated === false) { return new WP_Error('database_update_failed', $wpdb->last_error ?: 'Could not update the record.', array('status'=>400)); }
        if ($old_link && isset($data['wp_user_id']) && $old_link !== (int)$data['wp_user_id'] && get_user_by('id',$old_link)) {
            WP_Session_Tokens::get_instance($old_link)->destroy_all();
        }

        if ($password !== '') { wp_set_password($password, (int)$password_user_id); if ((int)$password_user_id === get_current_user_id()) { wp_set_auth_cookie((int)$password_user_id, true, is_ssl()); } }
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
        if ($app_user['userType'] === 'HR') {
            if (!in_array($resource,array('users','designations','festivals'),true)) return new WP_Error('forbidden','HR cannot modify this record.',array('status'=>403));
            if ($resource === 'users') {
                $input = $request->get_json_params() ?: array();
                if (($input['userType'] ?? '') === 'Admin') return new WP_Error('forbidden','HR cannot manage administrators.',array('status'=>403));
                global $wpdb; $target = $wpdb->get_row($wpdb->prepare('SELECT user_type,wp_user_id FROM '.self::table('users').' WHERE id=%d',(int)$request['id']),ARRAY_A);
                if ($target && ($target['user_type']==='Admin' || user_can((int)$target['wp_user_id'],'manage_options'))) return new WP_Error('forbidden','HR cannot manage administrators.',array('status'=>403));
            }
        }

        if (!isset(self::field_map()[$resource])) { return new WP_Error('invalid_table', 'Unknown record type.', array('status'=>404)); }
        $id = (int)$request['id'];
        $admin = self::require_admin($app_user);
        if (is_wp_error($admin)) return $admin;
        $deleted = $wpdb->delete(self::table($resource), array('id'=>$id), array('%d'));
        if ($deleted && $resource==='attendance') $wpdb->delete(self::table('breaks'),array('attendance_id'=>$id));
        if ($deleted === false) { return new WP_Error('database_delete_failed', $wpdb->last_error ?: 'Could not delete the record.', array('status'=>400)); }
        return rest_ensure_response(array('success'=>true));
    }

    public static function save_setting($request) {
        global $wpdb;
        $app_user = self::current_app_user();
        if (!is_wp_error($app_user) && $app_user['userType']==='HR') return new WP_Error('forbidden','HR cannot modify settings.',array('status'=>403));
        $admin = self::require_admin($app_user);
        if (is_wp_error($admin)) { return $admin; }
        $key = sanitize_key($request['key']);
        if ($key === 'sunday_off') return new WP_Error('retired_setting','Configure weekly offs per user.',array('status'=>400));
        $value = $request->get_param('value');
        if (!$key || !is_array($value)) { return new WP_Error('invalid_setting', 'Invalid setting.', array('status'=>400)); }
        if ($key === 'sunday_off') {
            if (!isset($value['yes']) || !is_bool($value['yes'])) return new WP_Error('invalid_sunday_off','Select Yes or No.',array('status'=>400));
            $table = self::table('settings');
            $old = json_decode((string)$wpdb->get_var($wpdb->prepare("SELECT setting_value FROM $table WHERE setting_key = %s", $key)),true);
            $history = $old['history'] ?? array();
            $today = (new DateTimeImmutable('now',new DateTimeZone('Asia/Kolkata')))->format('Y-m-d');
            $history = array_values(array_filter($history,function($entry) use ($today){return $entry['date'] !== $today;}));
            $history[] = array('date'=>$today,'yes'=>$value['yes']);
            $value = array('history'=>$history);
        }
        if ($key === 'cl_policy') {
            foreach (array('credit','limit') as $field) {
                if (!isset($value[$field]) || filter_var($value[$field], FILTER_VALIDATE_INT, array('options'=>array('min_range'=>0,'max_range'=>366)))===false) return new WP_Error('invalid_cl','Enter whole CL values from 0 to 366.',array('status'=>400));
            }
            $table=self::table('settings');
            $old=json_decode((string)$wpdb->get_var($wpdb->prepare("SELECT setting_value FROM $table WHERE setting_key=%s",$key)),true);
            $today=self::ist_now()->format('Y-m-d');
            $history=array_values(array_filter($old['history']??array(),function($entry) use ($today){return $entry['date']!==$today;}));
            $history[]=array('date'=>$today,'credit'=>(int)$value['credit'],'limit'=>(int)$value['limit']);
            $value=array('history'=>$history);
        }
        if ($key === 'thresholds') {
            foreach (array('in_time','out_time') as $field) {
                if (!isset($value[$field]) || !is_string($value[$field]) || !preg_match('/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/D',$value[$field])) return new WP_Error('invalid_time','Enter valid office timings.',array('status'=>400));
            }
            foreach (array('late','early') as $field) {
                if (!isset($value[$field]) || filter_var($value[$field],FILTER_VALIDATE_INT,array('options'=>array('min_range'=>0,'max_range'=>1440)))===false) return new WP_Error('invalid_grace','Enter valid grace minutes.',array('status'=>400));
                $value[$field]=(int)$value[$field];
            }
        }
        if ($key === 'color_theme') {
            $theme = $value['theme'] ?? null;
            if (!is_string($theme) || !in_array($theme, array_merge(array_map('strval', range(0,23)), array('custom')), true)) return new WP_Error('invalid_theme','Invalid theme.',array('status'=>400));
            if ($theme === 'custom') { $palette = $value['palette'] ?? null; if (!is_array($palette) || count($palette)!==6 || array_filter($palette, function($c){return !is_string($c)||!preg_match('/^#[0-9a-fA-F]{6}$/D',$c);})) return new WP_Error('invalid_palette','Invalid palette.',array('status'=>400)); update_option('bsa_custom_palette',array_values($palette),false); }
            update_option('bsa_color_theme', $theme, false);
            return rest_ensure_response(array('key'=>$key,'value'=>array('theme'=>$theme)));
        }
        if ($key === 'google_login') {
            if (!current_user_can('manage_options')) return new WP_Error('forbidden','Only WordPress administrators can configure Google login.',array('status'=>403));
            $result=self::google_save($value['client_id']??'', $value['client_secret']??'');
            return is_wp_error($result)?$result:rest_ensure_response(array('configured'=>true));
        }
        if ($key === 'geoapify') {
            $api = trim((string)($value['api_key'] ?? ''));
            $action = $value['action'] ?? 'save';
            if ($action === 'remove') { delete_option('bsa_geoapify_key'); return rest_ensure_response(array('configured'=>false)); }
            if ($api === '') $api = get_option('bsa_geoapify_key', '');
            if (!preg_match('/^[a-zA-Z0-9_-]{16,128}$/D', $api)) return new WP_Error('invalid_key','Enter a valid Geoapify API key.',array('status'=>400));
            $test = self::geoapify_lookup($api, 52.52, 13.405);
            if (is_wp_error($test)) return $test;
            if ($action === 'save') update_option('bsa_geoapify_key', $api, false);
            return rest_ensure_response(array('configured'=>(bool)get_option('bsa_geoapify_key',''),'sample'=>$test));
        }
        if ($key === 'office_location') {
            if (empty($value['address']) || !isset($value['lat'],$value['lng'],$value['radius']) || !is_numeric($value['lat']) || !is_numeric($value['lng']) || !is_numeric($value['radius']) || abs((float)$value['lat'])>90 || abs((float)$value['lng'])>180 || (float)$value['radius']<10 || (float)$value['radius']>1000) return new WP_Error('invalid_office','Enter an address, valid coordinates and a radius of 10–1000 metres.',array('status'=>400));
            $value = array('name'=>sanitize_text_field($value['name'] ?? ''),'address'=>sanitize_text_field($value['address']),'lat'=>(float)$value['lat'],'lng'=>(float)$value['lng'],'radius'=>(float)$value['radius']);
        }
        if ($key === 'company_logo') {
            $image = $value['image'] ?? null;
            if (!is_string($image)) { return new WP_Error('invalid_logo', 'Invalid logo.', array('status'=>400)); }
            if ($image !== '') {
                if (strlen($image) > 700000 || !preg_match('#^data:(image/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$#D', $image, $parts)) { return new WP_Error('invalid_logo', 'Choose a PNG, JPG or WebP up to 512 KB.', array('status'=>400)); }
                $bytes = base64_decode($parts[2], true);
                $info = $bytes !== false ? @getimagesizefromstring($bytes) : false;
                if (!$info || strlen($bytes) > 524288 || $info['mime'] !== $parts[1] || $info[0] > 4096 || $info[1] > 4096) { return new WP_Error('invalid_logo', 'Invalid image or image too large.', array('status'=>400)); }
                $image = 'data:' . $info['mime'] . ';base64,' . base64_encode($bytes);
            }
            $value = array('image'=>$image);
        }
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
