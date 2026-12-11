import 'package:firebase_core/firebase_core.dart' show FirebaseOptions;
import 'package:flutter/foundation.dart'
    show defaultTargetPlatform, kIsWeb, TargetPlatform;
import 'package:flutter_dotenv/flutter_dotenv.dart';

class DefaultFirebaseOptions {
  static String get _apiKey {
    final envKey = dotenv.isInitialized ? dotenv.env['FIREBASE_API_KEY'] : null;
    if (envKey != null && envKey.isNotEmpty) {
      return envKey;
    }
    return const String.fromEnvironment('FIREBASE_API_KEY');
  }

  static FirebaseOptions get currentPlatform {
    if (kIsWeb) {
      return web;
    }
    switch (defaultTargetPlatform) {
      case TargetPlatform.android:
        return android;
      case TargetPlatform.iOS:
        return ios;
      case TargetPlatform.macOS:
        return macos;
      case TargetPlatform.windows:
        throw UnsupportedError(
          'DefaultFirebaseOptions have not been configured for windows - '
          'you can reconfigure this by running the FlutterFire CLI again.',
        );
      case TargetPlatform.linux:
        throw UnsupportedError(
          'DefaultFirebaseOptions have not been configured for linux - '
          'you can reconfigure this by running the FlutterFire CLI again.',
        );
      default:
        throw UnsupportedError(
          'DefaultFirebaseOptions are not supported for this platform.',
        );
    }
  }

  static FirebaseOptions get web => FirebaseOptions(
    apiKey: _apiKey,
    appId: '1:129260633215:web:d239b4ad4c73efe32a134a',
    messagingSenderId: '129260633215',
    projectId: 'quickaid-aecc4',
    authDomain: 'quickaid-aecc4.firebaseapp.com',
    storageBucket: 'quickaid-aecc4.firebasestorage.app',
    measurementId: 'G-R0DX4CB4Q0',
  );

  static FirebaseOptions get android => FirebaseOptions(
    apiKey: _apiKey,
    appId: '1:129260633215:android:1234567890abcdef', // Placeholder for Android if needed
    messagingSenderId: '129260633215',
    projectId: 'quickaid-aecc4',
    storageBucket: 'quickaid-aecc4.firebasestorage.app',
  );

  static FirebaseOptions get ios => FirebaseOptions(
    apiKey: _apiKey,
    appId: '1:129260633215:ios:1234567890abcdef', // Placeholder
    messagingSenderId: '129260633215',
    projectId: 'quickaid-aecc4',
    storageBucket: 'quickaid-aecc4.firebasestorage.app',
    iosBundleId: 'com.example.quickaid',
  );

  static FirebaseOptions get macos => FirebaseOptions(
    apiKey: _apiKey,
    appId: '1:129260633215:ios:1234567890abcdef', // Placeholder
    messagingSenderId: '129260633215',
    projectId: 'quickaid-aecc4',
    storageBucket: 'quickaid-aecc4.firebasestorage.app',
    iosBundleId: 'com.example.quickaid',
  );
}
