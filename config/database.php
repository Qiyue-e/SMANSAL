<?php

return [
    'default' => 'pgsql',
    'connections' => [
        'pgsql' => [
            'driver' => 'pgsql',
            'host' => env('DB_HOST', '127.0.0.1'),
            'port' => env('DB_PORT', 5432),
            'database' => env('DB_DATABASE', 'postgres'),
            'username' => env('DB_USERNAME', 'postgres'),
            'password' => env('DB_PASSWORD'),
            'charset' => 'utf8',
            'timezone' => 'UTC',
            'prefix' => '',
            'search_path' => 'smansal',
            'sslmode' => env('DB_SSLMODE', 'require'),
            'sslrootcert' => env('DB_SSLROOTCERT'),
        ],
    ],
    'migrations' => ['table' => 'migrations', 'update_date_on_publish' => true],
];
