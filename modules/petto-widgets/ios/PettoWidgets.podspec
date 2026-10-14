Pod::Spec.new do |s|
  s.name           = 'PettoWidgets'
  s.version        = '1.0.0'
  s.summary        = "Hands PETTO's home screen widgets what they show"
  s.description    = "Writes the widgets' snapshot into the App Group, reads the ticks made on them, and reloads them."
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'WidgetKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,swift}"
end
