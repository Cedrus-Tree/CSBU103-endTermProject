extends Node2D

@export var floor_tiles: TileMapLayer
@export var wall_tiles: TileMapLayer
@export var target_tiles: TileMapLayer
@export var box_tiles: TileMapLayer

@export var tiles_holder: Node2D
@export var player: AnimatedSprite2D
@export var camera_2d: Camera2D

const SOURCE_ID := 0

enum TileLayer { FLOOR, WALL, TARGET, TARGET_BOX, BOX }

# Layer -> key used in level_data.json
const LAYER_JSON_KEYS := {
	TileLayer.FLOOR: "Floor",
	TileLayer.WALL: "Walls",
	TileLayer.TARGET: "Targets",
	TileLayer.TARGET_BOX: "TargetBoxes",
	TileLayer.BOX: "Boxes",
}

var _layer_map: Dictionary = {}
var _tile_size := 32
var _player_tile := Vector2i.ZERO
var _total_moves := 0
var _total_target := 0
var _level_name := "1"
var _completed := false


func _ready() -> void:
	_set_up_layer_map()
	_tile_size = floor_tiles.tile_set.tile_size.x
	call_deferred("_set_up_level")


func _set_up_layer_map() -> void:
	_layer_map = {
		TileLayer.FLOOR: floor_tiles,
		TileLayer.WALL: wall_tiles,
		TileLayer.TARGET: target_tiles,
		TileLayer.BOX: box_tiles,
		TileLayer.TARGET_BOX: box_tiles,
	}


func _process(_delta: float) -> void:
	if Input.is_action_just_pressed("exit"):
		GameManager.load_main_scene()
		return
	if Input.is_action_just_pressed("reload"):
		_set_up_level()
		return
	if _completed:
		return

	var md := _get_input_direction()
	if md != Vector2i.ZERO:
		_player_move(md)


func _cell_is_wall(cell: Vector2i) -> bool:
	return wall_tiles.get_cell_source_id(cell) != -1


func _cell_is_box(cell: Vector2i) -> bool:
	return box_tiles.get_cell_source_id(cell) != -1


func _cell_is_target(cell: Vector2i) -> bool:
	return target_tiles.get_cell_source_id(cell) != -1


func _cell_is_empty(cell: Vector2i) -> bool:
	return not _cell_is_wall(cell) and not _cell_is_box(cell)


func _box_can_move(box_tile: Vector2i, direction: Vector2i) -> bool:
	return _cell_is_empty(box_tile + direction)


func _move_box(box_tile: Vector2i, direction: Vector2i) -> void:
	var new_tile := box_tile + direction

	if _cell_is_target(box_tile):
		_total_target += 1

	box_tiles.erase_cell(box_tile)

	var layer := TileLayer.BOX
	if _cell_is_target(new_tile):
		layer = TileLayer.TARGET_BOX
		_total_target -= 1

	box_tiles.set_cell(new_tile, SOURCE_ID, _get_atlas_coord_for_layer(layer))


func _player_move(md: Vector2i) -> void:
	var new_tile := _player_tile + md

	if _cell_is_wall(new_tile):
		return

	if _cell_is_box(new_tile):
		if not _box_can_move(new_tile, md):
			return
		_move_box(new_tile, md)

	if md == Vector2i.LEFT:
		player.flip_h = true
	elif md == Vector2i.RIGHT:
		player.flip_h = false

	_total_moves += 1
	SignalManager.on_move_made.emit(_total_moves)

	_place_player_on_tile(new_tile)

	if _total_target <= 0:
		_completed = true
		ScoreSync.level_completed(_level_name, _total_moves)


func _get_input_direction() -> Vector2i:
	if Input.is_action_just_pressed("right"):
		return Vector2i.RIGHT
	if Input.is_action_just_pressed("left"):
		return Vector2i.LEFT
	if Input.is_action_just_pressed("up"):
		return Vector2i.UP
	if Input.is_action_just_pressed("down"):
		return Vector2i.DOWN
	return Vector2i.ZERO


func _place_player_on_tile(tile_coord: Vector2i) -> void:
	player.position = tiles_holder.position + Vector2(tile_coord * _tile_size)
	_player_tile = tile_coord


func _get_atlas_coord_for_layer(layer: TileLayer) -> Vector2i:
	match layer:
		TileLayer.TARGET_BOX:
			return Vector2i(0, 0)
		TileLayer.BOX:
			return Vector2i(1, 0)
		TileLayer.WALL:
			return Vector2i(2, 0)
		TileLayer.FLOOR:
			return Vector2i(randi_range(3, 8), 0)
		TileLayer.TARGET:
			return Vector2i(9, 0)
	return Vector2i.ZERO


func _clear_tiles() -> void:
	for layer in _layer_map.values():
		layer.clear()


func _add_tile_to_layer(layer: TileLayer, tile_coord: Vector2i) -> void:
	var tml: TileMapLayer = _layer_map[layer]
	tml.set_cell(tile_coord, SOURCE_ID, _get_atlas_coord_for_layer(layer))


func _set_up_layer(layer: TileLayer) -> void:
	var tiles := GameData.get_level_tiles(_level_name, LAYER_JSON_KEYS[layer])
	for tile_coord in tiles:
		if layer == TileLayer.TARGET:
			_total_target += 1
		elif layer == TileLayer.TARGET_BOX:
			_total_target -= 1
		_add_tile_to_layer(layer, tile_coord)


func _set_up_level() -> void:
	_total_moves = 0
	_total_target = 0
	_completed = false
	_level_name = GameManager.selected_level

	_clear_tiles()

	for layer in _layer_map.keys():
		_set_up_layer(layer)

	_place_player_on_tile(GameData.get_player_start(_level_name))
	_move_camera()
	SignalManager.on_new_game.emit(_level_name)


func _move_camera() -> void:
	var used_rect := floor_tiles.get_used_rect()
	var center := Vector2(used_rect.position + used_rect.size / 2) * _tile_size
	camera_2d.position = center

	await get_tree().create_timer(0.03).timeout
	_reveal()


func _reveal() -> void:
	tiles_holder.show()
	player.show()
