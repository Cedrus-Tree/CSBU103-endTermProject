extends Control

var _level_button_scene: PackedScene = load("res://Scenes/LevelButton/LevelButton.tscn")

@export var total_level := 36
@export var level_button_grid: GridContainer


func _ready() -> void:
	_set_up_levels()


func _process(_delta: float) -> void:
	# Quitting makes no sense inside a browser tab.
	if Input.is_action_just_pressed("exit") and not OS.has_feature("web"):
		get_tree().quit()


func _set_up_levels() -> void:
	var count := mini(total_level, GameData.get_level_count())
	for i in range(1, count + 1):
		var level_button = _level_button_scene.instantiate()
		level_button.set_level_number_str(str(i))
		level_button_grid.add_child.call_deferred(level_button)
