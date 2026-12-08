import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_app/auth/auth_service.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

class _MemoryTokenStorage implements TokenStorage {
  String? value;

  @override
  Future<String?> read() async => value;

  @override
  Future<void> write(String token) async {
    value = token;
  }

  @override
  Future<void> delete() async {
    value = null;
  }
}

Map<String, Object> _user({String role = 'Teacher'}) => {
  'id': 'user-1',
  'name': 'Alex Example',
  'email': 'alex@example.com',
  'role': role,
};

http.Response _jsonResponse(Map<String, Object?> body, int statusCode) =>
    http.Response(jsonEncode(body), statusCode);

void main() {
  group('browser authentication', () {
    test('fetches CSRF before login and sends it with cookie login', () async {
      final requests = <http.Request>[];
      final service = AuthService(
        baseUrl: 'http://localhost:5050/',
        isWebClient: true,
        client: MockClient((request) async {
          requests.add(request);
          if (request.url.path == '/api/auth/csrf') {
            return _jsonResponse({
              'success': true,
              'csrfToken': 'csrf-value',
            }, 200);
          }
          return _jsonResponse({'success': true, 'user': _user()}, 200);
        }),
      );

      final user = await service.login(
        email: ' alex@example.com ',
        password: 'secret-password',
      );

      expect(user.role, 'Teacher');
      expect(requests, hasLength(2));
      expect(requests.first.method, 'GET');
      expect(requests.last.method, 'POST');
      expect(requests.last.headers['X-CSRF-Token'], 'csrf-value');
      expect(requests.last.headers.containsKey('Authorization'), isFalse);
      expect(jsonDecode(requests.last.body), {
        'email': 'alex@example.com',
        'password': 'secret-password',
      });
      service.close();
    });

    test('refreshes CSRF before browser logout', () async {
      final requests = <http.Request>[];
      final service = AuthService(
        baseUrl: 'http://localhost:5050',
        isWebClient: true,
        client: MockClient((request) async {
          requests.add(request);
          if (request.url.path == '/api/auth/csrf') {
            return _jsonResponse({
              'success': true,
              'csrfToken': 'logout-csrf',
            }, 200);
          }
          return _jsonResponse({'success': true}, 200);
        }),
      );

      await service.logout();

      expect(requests.map((request) => request.url.path), [
        '/api/auth/csrf',
        '/api/auth/logout',
      ]);
      expect(requests.last.headers['X-CSRF-Token'], 'logout-csrf');
      service.close();
    });
  });

  group('native authentication', () {
    test('stores bearer token and clears expired sessions', () async {
      final storage = _MemoryTokenStorage();
      final requests = <http.Request>[];
      final service = AuthService(
        baseUrl: 'http://10.0.2.2:5050',
        isWebClient: false,
        tokenStorage: storage,
        client: MockClient((request) async {
          requests.add(request);
          if (request.url.path == '/api/auth/login') {
            return _jsonResponse({
              'success': true,
              'user': _user(role: 'Student'),
              'accessToken': 'test-token',
              'tokenType': 'Bearer',
              'expiresIn': 3600,
            }, 200);
          }
          return _jsonResponse({
            'success': false,
            'message': 'Authentication required.',
          }, 401);
        }),
      );

      final user = await service.login(
        email: 'alex@example.com',
        password: 'secret-password',
      );
      expect(user.role, 'Student');
      expect(storage.value, 'test-token');
      expect(requests.first.headers['X-Client-Type'], 'native');

      expect(await service.currentUser(), isNull);
      expect(requests.last.headers['Authorization'], 'Bearer test-token');
      expect(storage.value, isNull);
      service.close();
    });

    test(
      'surfaces invalid credentials without returning a successful session',
      () async {
        final storage = _MemoryTokenStorage();
        final service = AuthService(
          baseUrl: 'http://10.0.2.2:5050',
          isWebClient: false,
          tokenStorage: storage,
          client: MockClient(
            (_) async => _jsonResponse({
              'success': false,
              'message': 'Invalid email or password.',
            }, 401),
          ),
        );

        await expectLater(
          service.login(email: 'wrong@example.com', password: 'incorrect'),
          throwsA(
            isA<AuthException>().having(
              (error) => error.message,
              'message',
              'Invalid email or password.',
            ),
          ),
        );
        expect(storage.value, isNull);
        service.close();
      },
    );
  });
}
