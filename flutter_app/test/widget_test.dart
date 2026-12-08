import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_app/auth/auth_service.dart';
import 'package:flutter_app/main.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  testWidgets('login navigates to the dashboard for the backend role', (
    tester,
  ) async {
    final service = AuthService(
      baseUrl: 'http://localhost:5050',
      isWebClient: true,
      client: MockClient((request) async {
        switch (request.url.path) {
          case '/api/auth/me':
            return http.Response(
              jsonEncode({
                'success': false,
                'message': 'Authentication required.',
              }),
              401,
            );
          case '/api/auth/csrf':
            return http.Response(
              jsonEncode({'success': true, 'csrfToken': 'test-csrf'}),
              200,
            );
          case '/api/auth/login':
            return http.Response(
              jsonEncode({
                'success': true,
                'user': {
                  'id': 'teacher-1',
                  'name': 'Taylor Teacher',
                  'email': 'teacher@example.com',
                  'role': 'Teacher',
                },
              }),
              200,
            );
          default:
            return http.Response('Not found', 404);
        }
      }),
    );

    await tester.pumpWidget(AssignmentHub(authService: service));
    await tester.pumpAndSettle();
    expect(find.text('AssignmentHub'), findsOneWidget);

    await tester.enterText(
      find.byType(TextFormField).first,
      'teacher@example.com',
    );
    await tester.enterText(find.byType(TextFormField).last, 'secret-password');
    await tester.tap(find.text('LOGIN'));
    await tester.pumpAndSettle();

    expect(find.text('Teacher Dashboard'), findsOneWidget);
    expect(find.text('Welcome, Taylor Teacher!'), findsOneWidget);
  });
}
