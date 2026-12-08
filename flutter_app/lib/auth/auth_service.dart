import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

import 'http_client_factory.dart';

abstract interface class TokenStorage {
  Future<String?> read();
  Future<void> write(String token);
  Future<void> delete();
}

class SecureTokenStorage implements TokenStorage {
  const SecureTokenStorage();

  static const _storage = FlutterSecureStorage();
  static const _tokenKey = 'assignmenthub_access_token';

  @override
  Future<String?> read() => _storage.read(key: _tokenKey);

  @override
  Future<void> write(String token) =>
      _storage.write(key: _tokenKey, value: token);

  @override
  Future<void> delete() => _storage.delete(key: _tokenKey);
}

class AuthException implements Exception {
  const AuthException(this.message);

  final String message;

  @override
  String toString() => message;
}

class AuthUser {
  const AuthUser({
    required this.id,
    required this.name,
    required this.email,
    required this.role,
  });

  final String id;
  final String name;
  final String email;
  final String role;

  factory AuthUser.fromJson(Object? value) {
    if (value is! Map<String, dynamic>) {
      throw const AuthException('The server returned an invalid user profile.');
    }

    final id = value['id'];
    final name = value['name'];
    final email = value['email'];
    final role = value['role'];
    if (id is! String ||
        name is! String ||
        email is! String ||
        role is! String ||
        (role != 'Teacher' && role != 'Student')) {
      throw const AuthException('The server returned an invalid user profile.');
    }

    return AuthUser(id: id, name: name, email: email, role: role);
  }
}

class AuthService {
  AuthService({
    required String baseUrl,
    required this.isWebClient,
    required this.client,
    TokenStorage? tokenStorage,
    this.timeout = const Duration(seconds: 15),
  }) : _baseUrl = baseUrl.replaceFirst(RegExp(r'/$'), ''),
       _tokenStorage = tokenStorage {
    if (!isWebClient && tokenStorage == null) {
      throw ArgumentError(
        'Native authentication requires secure token storage.',
      );
    }
  }

  factory AuthService.forCurrentPlatform() {
    const configuredBaseUrl = String.fromEnvironment('API_BASE_URL');
    final isWebClient = kIsWeb;
    final defaultBaseUrl = isWebClient
        ? 'http://localhost:5050'
        : 'http://10.0.2.2:5050';

    return AuthService(
      baseUrl: configuredBaseUrl.isEmpty ? defaultBaseUrl : configuredBaseUrl,
      isWebClient: isWebClient,
      client: createPlatformHttpClient(),
      tokenStorage: isWebClient ? null : const SecureTokenStorage(),
    );
  }

  final String _baseUrl;
  final bool isWebClient;
  final http.Client client;
  final TokenStorage? _tokenStorage;
  final Duration timeout;

  Future<AuthUser> login({
    required String email,
    required String password,
  }) async {
    final headers = <String, String>{'Content-Type': 'application/json'};
    if (isWebClient) {
      headers['X-CSRF-Token'] = await _getCsrfToken();
    } else {
      headers['X-Client-Type'] = 'native';
    }

    final response = await _send(
      'POST',
      '/api/auth/login',
      headers: headers,
      body: jsonEncode({'email': email.trim(), 'password': password}),
    );
    final payload = _decodeResponse(response);
    _throwForFailure(response, payload, isLogin: true);

    final user = AuthUser.fromJson(payload['user']);
    if (!isWebClient) {
      final token = payload['accessToken'];
      if (token is! String ||
          token.isEmpty ||
          payload['tokenType'] != 'Bearer' ||
          payload['expiresIn'] is! num) {
        throw const AuthException(
          'The server returned an invalid sign-in response.',
        );
      }
      await _writeToken(token);
    }

    return user;
  }

  Future<AuthUser?> currentUser() async {
    final headers = <String, String>{};
    if (!isWebClient) {
      final token = await _readToken();
      if (token == null || token.isEmpty) return null;
      headers['Authorization'] = 'Bearer $token';
    }

    final response = await _send('GET', '/api/auth/me', headers: headers);
    if (response.statusCode == 401) {
      if (!isWebClient) await _deleteToken();
      return null;
    }

    final payload = _decodeResponse(response);
    _throwForFailure(response, payload);
    return AuthUser.fromJson(payload['user']);
  }

  Future<void> logout() async {
    final headers = <String, String>{};
    if (isWebClient) {
      headers['X-CSRF-Token'] = await _getCsrfToken();
    } else {
      final token = await _readToken();
      if (token != null && token.isNotEmpty) {
        headers['Authorization'] = 'Bearer $token';
      }
    }

    try {
      final response = await _send(
        'POST',
        '/api/auth/logout',
        headers: headers,
      );
      final payload = _decodeResponse(response);
      _throwForFailure(response, payload);
    } finally {
      if (!isWebClient) await _deleteToken();
    }
  }

  Future<String> _getCsrfToken() async {
    final response = await _send('GET', '/api/auth/csrf');
    final payload = _decodeResponse(response);
    _throwForFailure(response, payload);
    final token = payload['csrfToken'];
    if (token is! String || token.isEmpty) {
      throw const AuthException('Unable to prepare a secure browser sign-in.');
    }
    return token;
  }

  Future<http.Response> _send(
    String method,
    String path, {
    Map<String, String> headers = const {},
    String? body,
  }) async {
    final request = http.Request(method, Uri.parse('$_baseUrl$path'))
      ..headers.addAll(headers);
    if (body != null) request.body = body;

    try {
      final streamed = await client.send(request).timeout(timeout);
      return await http.Response.fromStream(streamed).timeout(timeout);
    } on http.ClientException {
      throw const AuthException(
        'Unable to connect to AssignmentHub. Check your connection and try again.',
      );
    } on TimeoutException {
      throw const AuthException(
        'The request timed out. Check your connection and try again.',
      );
    }
  }

  Map<String, dynamic> _decodeResponse(http.Response response) {
    try {
      final decoded = jsonDecode(response.body);
      if (decoded is Map<String, dynamic>) return decoded;
    } on FormatException {
      throw const AuthException('The server returned an invalid response.');
    }
    throw const AuthException('The server returned an invalid response.');
  }

  void _throwForFailure(
    http.Response response,
    Map<String, dynamic> payload, {
    bool isLogin = false,
  }) {
    if (response.statusCode >= 200 && response.statusCode < 300) return;

    if (isLogin && response.statusCode == 401) {
      throw AuthException(_messageFrom(payload, 'Invalid email or password.'));
    }
    if (response.statusCode == 403) {
      throw AuthException(
        _messageFrom(
          payload,
          'The request could not be verified. Refresh and try again.',
        ),
      );
    }
    if (response.statusCode == 429) {
      throw const AuthException(
        'Too many authentication attempts. Try again later.',
      );
    }
    if (response.statusCode >= 500) {
      throw AuthException(
        _messageFrom(
          payload,
          'AssignmentHub is temporarily unavailable. Try again later.',
        ),
      );
    }
    throw AuthException(
      _messageFrom(payload, 'The request could not be completed.'),
    );
  }

  String _messageFrom(Map<String, dynamic> payload, String fallback) {
    final message = payload['message'];
    return message is String && message.isNotEmpty ? message : fallback;
  }

  Future<String?> _readToken() async {
    try {
      return await _tokenStorage!.read();
    } on PlatformException {
      throw const AuthException('Secure token storage is unavailable.');
    } on MissingPluginException {
      throw const AuthException('Secure token storage is unavailable.');
    }
  }

  Future<void> _writeToken(String token) async {
    try {
      await _tokenStorage!.write(token);
    } on PlatformException {
      throw const AuthException('Secure token storage is unavailable.');
    } on MissingPluginException {
      throw const AuthException('Secure token storage is unavailable.');
    }
  }

  Future<void> _deleteToken() async {
    try {
      await _tokenStorage!.delete();
    } on PlatformException {
      throw const AuthException('Secure token storage is unavailable.');
    } on MissingPluginException {
      throw const AuthException('Secure token storage is unavailable.');
    }
  }

  void close() => client.close();
}
