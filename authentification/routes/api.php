<?php

use App\Http\Controllers\AdminEmployeeAccountController;
use App\Http\Controllers\AuthController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:5,1');
Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:5,1');

Route::get('/', function () {
    return response()->json([
        'service' => 'Authentication Microservice',
        'status' => 'running',
        'version' => '1.0.0',
    ]);
});

Route::middleware('auth:sanctum')->group(function (): void {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/change-password', [AuthController::class, 'changePassword']);

    Route::middleware('password.changed')->group(function (): void {
        Route::get('/user', function (Request $request) {
            return $request->user();
        });

        Route::middleware('admin')->group(function (): void {
            Route::post('/admin/employees/accounts', [AdminEmployeeAccountController::class, 'store']);
        });
    });
});
